package handlers

import (
	"net"
	"net/http"
	"strconv"
	"strings"

	"goipam/database"
	"goipam/models"
	"goipam/services"

	"github.com/labstack/echo/v4"
	"gorm.io/gorm"
)

type CreateIPRequestPayload struct {
	SubnetID        uint   `json:"subnet_id"`
	RequestType     string `json:"request_type"` // create, update, delete
	TargetAddressID *uint  `json:"target_address_id"`
	RequestedIP     string `json:"requested_ip"`
	Status          string `json:"status"`
	Hostname        string `json:"hostname"`
	MACAddress      string `json:"mac_address"`
	RequesterName   string `json:"requester_name"`
	Owner           string `json:"owner"`
	Description     string `json:"description"`
}

type ApproveIPRequestPayload struct {
	IPAddress   *string `json:"ip_address"`
	Status      *string `json:"status"`
	Hostname    *string `json:"hostname"`
	MACAddress  *string `json:"mac_address"`
	Owner       *string `json:"owner"`
	Description *string `json:"description"`
}

type RejectIPRequestPayload struct {
	RejectReason string `json:"reject_reason"`
}

func isAllowedIPStatus(status string) bool {
	switch status {
	case "active", "reserved", "dhcp", "offline":
		return true
	default:
		return false
	}
}

func isAllowedRequestType(reqType string) bool {
	switch reqType {
	case "create", "update", "delete":
		return true
	default:
		return false
	}
}

func resolveOptionalString(override *string, fallback string) string {
	if override != nil {
		return strings.TrimSpace(*override)
	}
	return fallback
}

// ListIPRequests は依頼一覧を取得します（デフォルトは pending のみ）
func ListIPRequests(c echo.Context) error {
	query := database.DB.Model(&models.IPRequest{})

	if subnetIDStr := c.QueryParam("subnet_id"); subnetIDStr != "" {
		subnetID, err := strconv.ParseUint(subnetIDStr, 10, 32)
		if err != nil {
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid subnet_id"})
		}
		query = query.Where("subnet_id = ?", uint(subnetID))
	}

	statusParam := c.QueryParam("status")
	if statusParam == "" {
		statusParam = "pending"
	}
	if statusParam != "all" {
		query = query.Where("request_status = ?", statusParam)
	}

	var requests []models.IPRequest
	if err := query.Order("created_at DESC").Find(&requests).Error; err != nil {
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	if len(requests) > 0 {
		// サブネット名・CIDRを付与
		var subnets []models.Subnet
		if err := database.DB.Find(&subnets).Error; err == nil {
			subnetMap := make(map[uint]models.Subnet, len(subnets))
			for _, s := range subnets {
				subnetMap[s.ID] = s
			}
			for i := range requests {
				if s, ok := subnetMap[requests[i].SubnetID]; ok {
					requests[i].SubnetName = s.Name
					requests[i].SubnetCIDR = s.CIDR
				}
			}
		}

		// 修正・削除依頼に対して現在のIPアドレス情報を付与
		var targetIDs []uint
		for _, r := range requests {
			if r.TargetAddressID != nil {
				targetIDs = append(targetIDs, *r.TargetAddressID)
			}
		}
		if len(targetIDs) > 0 {
			var addrs []models.IPAddress
			if err := database.DB.Where("id IN ?", targetIDs).Find(&addrs).Error; err == nil {
				addrMap := make(map[uint]models.IPAddress, len(addrs))
				for _, a := range addrs {
					addrMap[a.ID] = a
				}
				for i := range requests {
					if requests[i].TargetAddressID != nil {
						if addr, ok := addrMap[*requests[i].TargetAddressID]; ok {
							addrCopy := addr
							requests[i].CurrentAddress = &addrCopy
						}
					}
				}
			}
		}
	}

	return c.JSON(http.StatusOK, requests)
}

// CreateIPRequest は読み取りモード等から管理者へIP登録・修正・削除依頼を送信します
func CreateIPRequest(c echo.Context) error {
	var payload CreateIPRequestPayload
	if err := c.Bind(&payload); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request body"})
	}

	reqType := strings.TrimSpace(payload.RequestType)
	if reqType == "" {
		reqType = "create"
	}
	if !isAllowedRequestType(reqType) {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "不正な依頼種別です"})
	}

	requesterName := strings.TrimSpace(payload.RequesterName)
	if requesterName == "" {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "依頼者名を入力してください"})
	}

	var req models.IPRequest
	var subnet models.Subnet

	switch reqType {
	case "create":
		if payload.SubnetID == 0 {
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "対象サブネットを指定してください"})
		}
		if err := database.DB.First(&subnet, payload.SubnetID).Error; err != nil {
			return c.JSON(http.StatusNotFound, echo.Map{"error": "指定されたサブネットが見つかりません"})
		}

		requestedIP := strings.TrimSpace(payload.RequestedIP)
		if requestedIP != "" {
			ip := net.ParseIP(requestedIP)
			if ip == nil || ip.To4() == nil {
				return c.JSON(http.StatusBadRequest, echo.Map{"error": "有効なIPv4アドレスを入力してください"})
			}
			requestedIP = ip.To4().String()

			_, ipNet, _ := net.ParseCIDR(subnet.CIDR)
			if !ipNet.Contains(ip) {
				return c.JSON(http.StatusBadRequest, echo.Map{"error": "指定されたIPアドレスはサブネット範囲外です"})
			}

			var existingCount int64
			database.DB.Model(&models.IPAddress{}).
				Where("subnet_id = ? AND ip_address = ?", subnet.ID, requestedIP).
				Count(&existingCount)
			if existingCount > 0 {
				return c.JSON(http.StatusConflict, echo.Map{"error": "このIPアドレスは既に台帳に登録されています"})
			}

			var pendingCount int64
			database.DB.Model(&models.IPRequest{}).
				Where("subnet_id = ? AND requested_ip = ? AND request_type = ? AND request_status = ?", subnet.ID, requestedIP, "create", "pending").
				Count(&pendingCount)
			if pendingCount > 0 {
				return c.JSON(http.StatusConflict, echo.Map{"error": "このIPアドレスに対して既に承認待ちの登録依頼が存在します"})
			}
		}

		status := strings.TrimSpace(payload.Status)
		if status == "" {
			status = "active"
		}
		if !isAllowedIPStatus(status) {
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "不正なステータスです"})
		}

		req = models.IPRequest{
			SubnetID:      subnet.ID,
			RequestType:   "create",
			RequestedIP:   requestedIP,
			Status:        status,
			Hostname:      strings.TrimSpace(payload.Hostname),
			MACAddress:    strings.TrimSpace(payload.MACAddress),
			RequesterName: requesterName,
			Owner:         strings.TrimSpace(payload.Owner),
			Description:   strings.TrimSpace(payload.Description),
			RequestStatus: "pending",
		}

	case "update", "delete":
		if payload.TargetAddressID == nil || *payload.TargetAddressID == 0 {
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "対象のIPアドレスIDを指定してください"})
		}

		var targetAddr models.IPAddress
		if err := database.DB.First(&targetAddr, *payload.TargetAddressID).Error; err != nil {
			return c.JSON(http.StatusNotFound, echo.Map{"error": "対象のIPアドレスが見つかりません"})
		}
		if err := database.DB.First(&subnet, targetAddr.SubnetID).Error; err != nil {
			return c.JSON(http.StatusNotFound, echo.Map{"error": "対象サブネットが見つかりません"})
		}

		var pendingCount int64
		database.DB.Model(&models.IPRequest{}).
			Where("target_address_id = ? AND request_status = ?", targetAddr.ID, "pending").
			Count(&pendingCount)
		if pendingCount > 0 {
			return c.JSON(http.StatusConflict, echo.Map{"error": "このIPアドレスには既に承認待ちの修正・削除依頼があります"})
		}

		if reqType == "update" {
			status := strings.TrimSpace(payload.Status)
			if status == "" {
				status = targetAddr.Status
			}
			if !isAllowedIPStatus(status) {
				return c.JSON(http.StatusBadRequest, echo.Map{"error": "不正なステータスです"})
			}

			req = models.IPRequest{
				SubnetID:        subnet.ID,
				RequestType:     "update",
				TargetAddressID: &targetAddr.ID,
				RequestedIP:     targetAddr.IPAddress,
				Status:          status,
				Hostname:        strings.TrimSpace(payload.Hostname),
				MACAddress:      strings.TrimSpace(payload.MACAddress),
				RequesterName:   requesterName,
				Owner:           strings.TrimSpace(payload.Owner),
				Description:     strings.TrimSpace(payload.Description),
				RequestStatus:   "pending",
			}
		} else {
			req = models.IPRequest{
				SubnetID:        subnet.ID,
				RequestType:     "delete",
				TargetAddressID: &targetAddr.ID,
				RequestedIP:     targetAddr.IPAddress,
				Status:          targetAddr.Status,
				Hostname:        targetAddr.Hostname,
				MACAddress:      targetAddr.MACAddress,
				RequesterName:   requesterName,
				Owner:           targetAddr.Owner,
				Description:     strings.TrimSpace(payload.Description),
				RequestStatus:   "pending",
			}
		}
	}

	if err := database.DB.Create(&req).Error; err != nil {
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	req.SubnetName = subnet.Name
	req.SubnetCIDR = subnet.CIDR
	return c.JSON(http.StatusCreated, req)
}

// ApproveIPRequest は依頼を承認して台帳へ反映（登録・修正・削除）し、依頼レコードを削除します（編集モード専用）
func ApproveIPRequest(c echo.Context) error {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request id"})
	}

	var payload ApproveIPRequestPayload
	if err := c.Bind(&payload); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request body"})
	}

	var resultAddr *models.IPAddress
	var approvedType string

	txErr := database.DB.Transaction(func(tx *gorm.DB) error {
		var ipReq models.IPRequest
		if err := tx.First(&ipReq, uint(id)).Error; err != nil {
			return echo.NewHTTPError(http.StatusNotFound, "依頼が見つかりません")
		}
		if ipReq.RequestStatus != "pending" {
			return echo.NewHTTPError(http.StatusConflict, "この依頼は既に処理済みです")
		}

		approvedType = ipReq.RequestType
		if approvedType == "" {
			approvedType = "create"
		}

		switch approvedType {
		case "create":
			var subnet models.Subnet
			if err := tx.First(&subnet, ipReq.SubnetID).Error; err != nil {
				return echo.NewHTTPError(http.StatusNotFound, "対象サブネットが見つかりません")
			}

			targetIP := resolveOptionalString(payload.IPAddress, ipReq.RequestedIP)
			if targetIP == "" {
				var usedIPs []string
				tx.Model(&models.IPAddress{}).Where("subnet_id = ?", subnet.ID).Pluck("ip_address", &usedIPs)
				freeIP, err := services.FindFirstFreeIP(subnet.CIDR, usedIPs, subnet.DHCPStartIP, subnet.DHCPEndIP)
				if err != nil {
					return echo.NewHTTPError(http.StatusConflict, "空きIPが見つかりませんでした: "+err.Error())
				}
				targetIP = freeIP
			} else {
				ip := net.ParseIP(targetIP)
				if ip == nil || ip.To4() == nil {
					return echo.NewHTTPError(http.StatusBadRequest, "有効なIPv4アドレスを指定してください")
				}
				targetIP = ip.To4().String()

				_, ipNet, _ := net.ParseCIDR(subnet.CIDR)
				if !ipNet.Contains(ip) {
					return echo.NewHTTPError(http.StatusBadRequest, "指定されたIPアドレスはサブネット範囲外です")
				}
			}

			status := resolveOptionalString(payload.Status, ipReq.Status)
			if !isAllowedIPStatus(status) {
				return echo.NewHTTPError(http.StatusBadRequest, "不正なステータスです")
			}

			owner := resolveOptionalString(payload.Owner, ipReq.Owner)
			if owner == "" {
				owner = ipReq.RequesterName
			}

			addr := models.IPAddress{
				SubnetID:    subnet.ID,
				IPAddress:   targetIP,
				Status:      status,
				AliveStatus: "unknown",
				Hostname:    resolveOptionalString(payload.Hostname, ipReq.Hostname),
				MACAddress:  resolveOptionalString(payload.MACAddress, ipReq.MACAddress),
				Description: resolveOptionalString(payload.Description, ipReq.Description),
				Owner:       owner,
			}

			if err := tx.Create(&addr).Error; err != nil {
				return echo.NewHTTPError(http.StatusConflict, "IPアドレスの登録に失敗しました（既に登録済みの可能性があります）")
			}

			// discovered_hosts にあれば registered に更新
			tx.Model(&models.DiscoveredHost{}).
				Where("subnet_id = ? AND ip_address = ?", subnet.ID, targetIP).
				Update("status", "registered")

			resultAddr = &addr

		case "update":
			if ipReq.TargetAddressID == nil {
				return echo.NewHTTPError(http.StatusBadRequest, "対象のIPアドレスIDが指定されていません")
			}
			var addr models.IPAddress
			if err := tx.First(&addr, *ipReq.TargetAddressID).Error; err != nil {
				return echo.NewHTTPError(http.StatusNotFound, "対象のIPアドレスが見つかりません（既に削除されている可能性があります）")
			}

			status := resolveOptionalString(payload.Status, ipReq.Status)
			if !isAllowedIPStatus(status) {
				return echo.NewHTTPError(http.StatusBadRequest, "不正なステータスです")
			}

			updates := map[string]interface{}{
				"status":      status,
				"hostname":    resolveOptionalString(payload.Hostname, ipReq.Hostname),
				"mac_address": resolveOptionalString(payload.MACAddress, ipReq.MACAddress),
				"owner":       resolveOptionalString(payload.Owner, ipReq.Owner),
				"description": resolveOptionalString(payload.Description, ipReq.Description),
			}
			if err := tx.Model(&addr).Updates(updates).Error; err != nil {
				return err
			}
			tx.First(&addr, addr.ID)
			resultAddr = &addr

		case "delete":
			if ipReq.TargetAddressID == nil {
				return echo.NewHTTPError(http.StatusBadRequest, "対象のIPアドレスIDが指定されていません")
			}
			var addr models.IPAddress
			if err := tx.First(&addr, *ipReq.TargetAddressID).Error; err != nil {
				return echo.NewHTTPError(http.StatusNotFound, "対象のIPアドレスが見つかりません（既に削除されている可能性があります）")
			}
			if err := tx.Delete(&addr).Error; err != nil {
				return err
			}
		}

		// 承認時に依頼レコードを削除
		if err := tx.Delete(&ipReq).Error; err != nil {
			return err
		}

		return nil
	})

	if txErr != nil {
		if httpErr, ok := txErr.(*echo.HTTPError); ok {
			return c.JSON(httpErr.Code, echo.Map{"error": httpErr.Message})
		}
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": txErr.Error()})
	}

	return c.JSON(http.StatusOK, echo.Map{
		"approved_type": approvedType,
		"address":       resultAddr,
	})
}

// RejectIPRequest は依頼を却下します（編集モード専用）
func RejectIPRequest(c echo.Context) error {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request id"})
	}

	var ipReq models.IPRequest
	if err := database.DB.First(&ipReq, uint(id)).Error; err != nil {
		return c.JSON(http.StatusNotFound, echo.Map{"error": "依頼が見つかりません"})
	}
	if ipReq.RequestStatus != "pending" {
		return c.JSON(http.StatusConflict, echo.Map{"error": "この依頼は既に処理済みです"})
	}

	var payload RejectIPRequestPayload
	_ = c.Bind(&payload)

	if err := database.DB.Model(&ipReq).Updates(map[string]interface{}{
		"request_status": "rejected",
		"reject_reason":  strings.TrimSpace(payload.RejectReason),
	}).Error; err != nil {
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	database.DB.First(&ipReq, uint(id))
	return c.JSON(http.StatusOK, ipReq)
}

// DeleteIPRequest は依頼レコードを削除します（編集モード専用）
func DeleteIPRequest(c echo.Context) error {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request id"})
	}

	if err := database.DB.Delete(&models.IPRequest{}, uint(id)).Error; err != nil {
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	return c.NoContent(http.StatusNoContent)
}
