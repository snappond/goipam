package services

import (
	"testing"
	"time"

	"goipam/models"
)

func TestEditTokenIssueAndVerify(t *testing.T) {
	setting := &models.AppSetting{
		ID:              1,
		AuthInitialized: true,
		AuthEnabled:     true,
		PasswordHash:    "$2a$10$dummyhashvalue1234567890",
		TokenSecret:     "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
	}

	token, err := IssueEditToken(setting)
	if err != nil {
		t.Fatalf("unexpected error issuing token: %v", err)
	}

	now := time.Now()
	if !verifyTokenWithSetting(token, setting, now) {
		t.Errorf("expected freshly issued token to verify")
	}

	// 期限切れトークンは拒否されること
	expired := now.Add(EditTokenTTL + time.Minute)
	if verifyTokenWithSetting(token, setting, expired) {
		t.Errorf("expected expired token to be rejected")
	}

	// 改ざんトークンは拒否されること
	if verifyTokenWithSetting(token+"tamper", setting, now) {
		t.Errorf("expected tampered token to be rejected")
	}

	// パスワード変更後は旧トークンが無効化されること
	changedSetting := *setting
	changedSetting.PasswordHash = "$2a$10$anotherhashvalue987654321"
	if verifyTokenWithSetting(token, &changedSetting, now) {
		t.Errorf("expected token to be invalidated after password change")
	}

	// 認証無効時はトークン検証自体がfalseを返すこと（ミドルウェア側で常に編集モードになるため）
	disabledSetting := *setting
	disabledSetting.AuthEnabled = false
	if verifyTokenWithSetting(token, &disabledSetting, now) {
		t.Errorf("expected verifyTokenWithSetting to return false when AuthEnabled is false")
	}
}
