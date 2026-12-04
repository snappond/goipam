package handlers

import (
	"errors"
	"net/http"

	"goipam/middleware"
	"goipam/services"

	"github.com/labstack/echo/v4"
)

type SetupAuthRequest struct {
	Enable   bool   `json:"enable"`
	Password string `json:"password"`
}

type LoginAuthRequest struct {
	Password string `json:"password"`
}

type UpdatePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

type DisableAuthRequest struct {
	CurrentPassword string `json:"current_password"`
}

// GetAuthStatus は初期設定状況・認証有効状態・現在のリクエストが編集モードかを返します
func GetAuthStatus(c echo.Context) error {
	setting, err := services.GetAppSetting()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	isEditMode := true
	if setting.AuthEnabled {
		token := middleware.ExtractBearerToken(c)
		isEditMode = services.VerifyEditToken(token)
	}

	return c.JSON(http.StatusOK, echo.Map{
		"auth_initialized": setting.AuthInitialized,
		"auth_enabled":     setting.AuthEnabled,
		"is_edit_mode":     isEditMode,
	})
}

// SetupAuth は初回セットアップ画面でパスワード設定またはスキップを実行します
func SetupAuth(c echo.Context) error {
	setting, err := services.GetAppSetting()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	// 初回セットアップ済みかつ認証有効の場合は、認証済み編集モードのみ再設定可能
	if setting.AuthInitialized && setting.AuthEnabled {
		token := middleware.ExtractBearerToken(c)
		if !services.VerifyEditToken(token) {
			return c.JSON(http.StatusUnauthorized, echo.Map{
				"error": "既に初期設定が完了しています。変更には編集モード認証が必要です",
				"code":  "EDIT_MODE_REQUIRED",
			})
		}
	}

	var req SetupAuthRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request body"})
	}

	token, err := services.SetupAuth(req.Enable, req.Password)
	if err != nil {
		if errors.Is(err, services.ErrPasswordTooShort) {
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "パスワードは4文字以上で設定してください"})
		}
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	return c.JSON(http.StatusOK, echo.Map{
		"auth_initialized": true,
		"auth_enabled":     req.Enable,
		"is_edit_mode":     true,
		"token":            token,
	})
}

// LoginEditMode はパスワードを検証して編集モード用トークンを発行します
func LoginEditMode(c echo.Context) error {
	var req LoginAuthRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request body"})
	}

	token, err := services.LoginEditMode(req.Password)
	if err != nil {
		if errors.Is(err, services.ErrInvalidPassword) {
			return c.JSON(http.StatusUnauthorized, echo.Map{"error": "パスワードが正しくありません"})
		}
		if errors.Is(err, services.ErrAuthNotEnabled) {
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "現在パスワード認証は無効です"})
		}
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	return c.JSON(http.StatusOK, echo.Map{
		"token":        token,
		"is_edit_mode": true,
		"expires_in":   int(services.EditTokenTTL.Seconds()),
	})
}

// UpdateEditPassword は編集モードからパスワードを設定または変更します
func UpdateEditPassword(c echo.Context) error {
	var req UpdatePasswordRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request body"})
	}

	token, err := services.UpdateEditPassword(req.CurrentPassword, req.NewPassword)
	if err != nil {
		switch {
		case errors.Is(err, services.ErrInvalidPassword):
			return c.JSON(http.StatusUnauthorized, echo.Map{"error": "現在のパスワードが正しくありません"})
		case errors.Is(err, services.ErrPasswordTooShort):
			return c.JSON(http.StatusBadRequest, echo.Map{"error": "新しいパスワードは4文字以上で設定してください"})
		default:
			return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
		}
	}

	return c.JSON(http.StatusOK, echo.Map{
		"auth_initialized": true,
		"auth_enabled":     true,
		"is_edit_mode":     true,
		"token":            token,
	})
}

// DisableAuth はパスワード認証を解除し、常時編集モードに切り替えます
func DisableAuth(c echo.Context) error {
	var req DisableAuthRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"error": "invalid request body"})
	}

	if err := services.DisableAuth(req.CurrentPassword); err != nil {
		if errors.Is(err, services.ErrInvalidPassword) {
			return c.JSON(http.StatusUnauthorized, echo.Map{"error": "現在のパスワードが正しくありません"})
		}
		return c.JSON(http.StatusInternalServerError, echo.Map{"error": err.Error()})
	}

	return c.JSON(http.StatusOK, echo.Map{
		"auth_initialized": true,
		"auth_enabled":     false,
		"is_edit_mode":     true,
	})
}
