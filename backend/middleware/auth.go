package middleware

import (
	"net/http"
	"strings"

	"goipam/services"

	"github.com/labstack/echo/v4"
)

// ExtractBearerToken は Authorization ヘッダーから Bearer トークンを取り出します
func ExtractBearerToken(c echo.Context) string {
	authHeader := c.Request().Header.Get("Authorization")
	if authHeader == "" {
		return ""
	}
	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") {
		return strings.TrimSpace(parts[1])
	}
	return ""
}

// RequireEditMode は認証が有効な場合に有効な編集モードトークンを必須とするミドルウェアです。
// 認証が無効（スキップまたは解除済み）の場合は常に編集モードとして通過します。
func RequireEditMode(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		setting, err := services.GetAppSetting()
		if err != nil {
			return c.JSON(http.StatusInternalServerError, echo.Map{"error": "failed to check auth settings"})
		}

		// 認証なし（スキップ・無効化状態）の場合は常に編集モード
		if !setting.AuthEnabled {
			return next(c)
		}

		token := ExtractBearerToken(c)
		if !services.VerifyEditToken(token) {
			return c.JSON(http.StatusUnauthorized, echo.Map{
				"error": "編集モードの認証が必要です",
				"code":  "EDIT_MODE_REQUIRED",
			})
		}

		return next(c)
	}
}
