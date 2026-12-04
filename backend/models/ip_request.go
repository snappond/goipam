package models

import (
	"time"
)

// IPRequest は読み取りモードのユーザーから管理者へのIP登録・修正・削除依頼を表します
type IPRequest struct {
	ID              uint       `gorm:"primaryKey" json:"id"`
	SubnetID        uint       `gorm:"not null;index" json:"subnet_id"`
	SubnetName      string     `gorm:"-" json:"subnet_name,omitempty"`
	SubnetCIDR      string     `gorm:"-" json:"subnet_cidr,omitempty"`
	RequestType     string     `gorm:"size:20;default:'create';not null;index" json:"request_type"` // create, update, delete
	TargetAddressID *uint      `gorm:"index" json:"target_address_id"`
	CurrentAddress  *IPAddress `gorm:"-" json:"current_address,omitempty"`
	RequestedIP     string     `gorm:"size:15" json:"requested_ip"`
	Status          string     `gorm:"size:20;default:'active';not null" json:"status"`
	Hostname        string     `gorm:"size:255" json:"hostname"`
	MACAddress      string     `gorm:"size:20" json:"mac_address"`
	RequesterName   string     `gorm:"size:100;not null" json:"requester_name"`
	Owner           string     `gorm:"size:100" json:"owner"`
	Description     string     `gorm:"type:text" json:"description"`
	RequestStatus   string     `gorm:"size:20;default:'pending';not null;index" json:"request_status"` // pending, rejected (承認時はレコード削除)
	RejectReason    string     `gorm:"type:text" json:"reject_reason"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}
