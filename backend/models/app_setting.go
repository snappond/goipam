package models

import (
	"time"
)

// AppSetting はアプリケーション全体の設定（編集パスワード保護など）を保持するシングルトンテーブルです
type AppSetting struct {
	ID              uint      `gorm:"primaryKey" json:"id"`
	AuthInitialized bool      `gorm:"default:false;not null" json:"auth_initialized"`
	AuthEnabled     bool      `gorm:"default:false;not null" json:"auth_enabled"`
	PasswordHash    string    `gorm:"size:255" json:"-"`
	TokenSecret     string    `gorm:"size:64" json:"-"`
	UpdatedAt       time.Time `json:"updated_at"`
}
