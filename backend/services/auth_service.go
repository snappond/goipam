package services

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"goipam/database"
	"goipam/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const (
	EditTokenTTL      = 24 * time.Hour
	MinPasswordLength = 4
)

var (
	ErrAuthAlreadyInitialized = errors.New("initial setup is already completed")
	ErrInvalidPassword        = errors.New("invalid password")
	ErrPasswordTooShort       = errors.New("password must be at least 4 characters")
	ErrAuthNotEnabled         = errors.New("authentication is not enabled")
)

type editTokenPayload struct {
	Exp   int64  `json:"exp"`
	PwdFP string `json:"pwd_fp"`
}

func generateRandomSecret() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func passwordFingerprint(hash string) string {
	sum := sha256.Sum256([]byte(hash))
	return hex.EncodeToString(sum[:8])
}

// GetAppSetting はシングルトンのアプリ設定を取得（未作成なら初期化）します
func GetAppSetting() (*models.AppSetting, error) {
	var setting models.AppSetting
	err := database.DB.First(&setting, 1).Error
	if err == nil {
		if setting.TokenSecret == "" {
			secret, secErr := generateRandomSecret()
			if secErr != nil {
				return nil, secErr
			}
			database.DB.Model(&setting).Update("token_secret", secret)
			setting.TokenSecret = secret
		}
		return &setting, nil
	}

	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	secret, secErr := generateRandomSecret()
	if secErr != nil {
		return nil, secErr
	}

	setting = models.AppSetting{
		ID:              1,
		AuthInitialized: false,
		AuthEnabled:     false,
		TokenSecret:     secret,
	}
	if createErr := database.DB.Create(&setting).Error; createErr != nil {
		// 競合した場合は再取得
		if getErr := database.DB.First(&setting, 1).Error; getErr == nil {
			return &setting, nil
		}
		return nil, createErr
	}
	return &setting, nil
}

// IssueEditToken は現在の設定に紐づく署名付き編集モードトークンを発行します
func IssueEditToken(setting *models.AppSetting) (string, error) {
	payload := editTokenPayload{
		Exp:   time.Now().Add(EditTokenTTL).Unix(),
		PwdFP: passwordFingerprint(setting.PasswordHash),
	}
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	payloadB64 := base64.RawURLEncoding.EncodeToString(payloadBytes)
	sig := signPayload(payloadB64, setting.TokenSecret)
	return payloadB64 + "." + sig, nil
}

func signPayload(payloadB64, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payloadB64))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// VerifyEditToken は編集モードトークンの署名・有効期限・パスワード指紋を検証します
func VerifyEditToken(token string) bool {
	if token == "" {
		return false
	}
	setting, err := GetAppSetting()
	if err != nil {
		return false
	}
	return verifyTokenWithSetting(token, setting, time.Now())
}

func verifyTokenWithSetting(token string, setting *models.AppSetting, now time.Time) bool {
	if token == "" || setting == nil || !setting.AuthEnabled || setting.TokenSecret == "" {
		return false
	}
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return false
	}

	expectedSig := signPayload(parts[0], setting.TokenSecret)
	if !hmac.Equal([]byte(parts[1]), []byte(expectedSig)) {
		return false
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return false
	}

	var payload editTokenPayload
	if err := json.Unmarshal(payloadBytes, &payload); err != nil {
		return false
	}

	if now.Unix() > payload.Exp {
		return false
	}

	if payload.PwdFP != passwordFingerprint(setting.PasswordHash) {
		return false
	}

	return true
}

// SetupAuth は初回セットアップ（パスワード設定またはスキップ）を保存します
func SetupAuth(enable bool, password string) (string, error) {
	setting, err := GetAppSetting()
	if err != nil {
		return "", err
	}

	if !enable {
		err = database.DB.Model(setting).Updates(map[string]interface{}{
			"auth_initialized": true,
			"auth_enabled":     false,
			"password_hash":    "",
		}).Error
		return "", err
	}

	if len(password) < MinPasswordLength {
		return "", ErrPasswordTooShort
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}

	if err := database.DB.Model(setting).Updates(map[string]interface{}{
		"auth_initialized": true,
		"auth_enabled":     true,
		"password_hash":    string(hash),
	}).Error; err != nil {
		return "", err
	}

	setting.AuthInitialized = true
	setting.AuthEnabled = true
	setting.PasswordHash = string(hash)
	return IssueEditToken(setting)
}

// LoginEditMode はパスワードを検証して編集モードトークンを返します
func LoginEditMode(password string) (string, error) {
	setting, err := GetAppSetting()
	if err != nil {
		return "", err
	}
	if !setting.AuthEnabled {
		return "", ErrAuthNotEnabled
	}

	if err := bcrypt.CompareHashAndPassword([]byte(setting.PasswordHash), []byte(password)); err != nil {
		return "", ErrInvalidPassword
	}

	return IssueEditToken(setting)
}

// UpdateEditPassword は認証を有効化またはパスワード変更を行います
func UpdateEditPassword(currentPassword, newPassword string) (string, error) {
	setting, err := GetAppSetting()
	if err != nil {
		return "", err
	}

	if setting.AuthEnabled {
		if err := bcrypt.CompareHashAndPassword([]byte(setting.PasswordHash), []byte(currentPassword)); err != nil {
			return "", ErrInvalidPassword
		}
	}

	if len(newPassword) < MinPasswordLength {
		return "", ErrPasswordTooShort
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}

	if err := database.DB.Model(setting).Updates(map[string]interface{}{
		"auth_initialized": true,
		"auth_enabled":     true,
		"password_hash":    string(hash),
	}).Error; err != nil {
		return "", err
	}

	setting.AuthInitialized = true
	setting.AuthEnabled = true
	setting.PasswordHash = string(hash)
	return IssueEditToken(setting)
}

// DisableAuth はパスワード認証を無効化し、常時編集モードに切り替えます
func DisableAuth(currentPassword string) error {
	setting, err := GetAppSetting()
	if err != nil {
		return err
	}

	if setting.AuthEnabled {
		if err := bcrypt.CompareHashAndPassword([]byte(setting.PasswordHash), []byte(currentPassword)); err != nil {
			return ErrInvalidPassword
		}
	}

	return database.DB.Model(setting).Updates(map[string]interface{}{
		"auth_initialized": true,
		"auth_enabled":     false,
		"password_hash":    "",
	}).Error
}
