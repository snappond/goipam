package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"goipam/config"
	"goipam/database"
	"goipam/handlers"
	authmw "goipam/middleware"
	"goipam/services"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
)

func main() {
	cfg := config.LoadConfig()

	// データベース接続
	_, err := database.InitDB(cfg)
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	// アプリ設定（シングルトン）の初期化
	if _, err := services.GetAppSetting(); err != nil {
		log.Fatalf("Failed to initialize app settings: %v", err)
	}

	// バックグラウンドスケジューラ開始
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	services.StartBackgroundScheduler(ctx, cfg.ScanIntervalMin, cfg.DiscoverIntervalHr)

	// Echo サーバーの初期化
	e := echo.New()
	e.HideBanner = true

	// ミドルウェア
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: []string{"*"},
		AllowMethods: []string{http.MethodGet, http.MethodHead, http.MethodPut, http.MethodPatch, http.MethodPost, http.MethodDelete},
		AllowHeaders: []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
	}))

	// API ルーティング
	api := e.Group("/api")
	{
		api.GET("/health", func(c echo.Context) error {
			return c.JSON(http.StatusOK, echo.Map{"status": "ok", "time": time.Now().UTC()})
		})

		// 認証 & 編集モード管理 API
		auth := api.Group("/auth")
		{
			auth.GET("/status", handlers.GetAuthStatus)
			auth.POST("/setup", handlers.SetupAuth)
			auth.POST("/login", handlers.LoginEditMode)
			auth.PUT("/password", handlers.UpdateEditPassword, authmw.RequireEditMode)
			auth.POST("/disable", handlers.DisableAuth, authmw.RequireEditMode)
		}

		// サブネット API
		subnets := api.Group("/subnets")
		{
			subnets.GET("", handlers.ListSubnets)
			subnets.POST("", handlers.CreateSubnet, authmw.RequireEditMode)
			subnets.GET("/:id", handlers.GetSubnet)
			subnets.PUT("/:id", handlers.UpdateSubnet, authmw.RequireEditMode)
			subnets.DELETE("/:id", handlers.DeleteSubnet, authmw.RequireEditMode)
			subnets.GET("/:id/first-free", handlers.GetFirstFreeIP)

			// サブネット配下の IP アドレス
			subnets.GET("/:id/addresses", handlers.ListIPAddresses)
			subnets.POST("/:id/addresses", handlers.CreateIPAddress, authmw.RequireEditMode)

			// サブネットのスキャン & 探索
			subnets.POST("/:id/scan-status", handlers.TriggerSubnetStatusScan, authmw.RequireEditMode)
			subnets.POST("/:id/discover", handlers.TriggerSubnetDiscovery, authmw.RequireEditMode)

			// 検出された未登録ホスト
			subnets.GET("/:id/discovered", handlers.ListDiscoveredHosts)
			subnets.DELETE("/:id/discovered", handlers.ClearSubnetDiscoveredHosts, authmw.RequireEditMode)
		}

		// IP アドレス個別 API
		addresses := api.Group("/addresses")
		{
			addresses.PUT("/:id", handlers.UpdateIPAddress, authmw.RequireEditMode)
			addresses.DELETE("/:id", handlers.DeleteIPAddress, authmw.RequireEditMode)
			addresses.POST("/:id/ping", handlers.PingSingleIP, authmw.RequireEditMode)
		}

		// 検出ホスト候補操作 API
		discovered := api.Group("/discovered")
		{
			discovered.POST("/:id/register", handlers.RegisterDiscoveredHost, authmw.RequireEditMode)
			discovered.DELETE("/:id", handlers.DeleteDiscoveredHost, authmw.RequireEditMode)
			discovered.POST("/batch-delete", handlers.BatchDeleteDiscoveredHosts, authmw.RequireEditMode)
		}

		// IP 登録依頼 API（一覧取得・送信は読み取りモードでも可能、承認・却下・削除は編集モード限定）
		requests := api.Group("/requests")
		{
			requests.GET("", handlers.ListIPRequests)
			requests.POST("", handlers.CreateIPRequest)
			requests.POST("/:id/approve", handlers.ApproveIPRequest, authmw.RequireEditMode)
			requests.POST("/:id/reject", handlers.RejectIPRequest, authmw.RequireEditMode)
			requests.DELETE("/:id", handlers.DeleteIPRequest, authmw.RequireEditMode)
		}
	}

	// グレースフルシャットダウン対応
	go func() {
		addr := ":" + cfg.Port
		log.Printf("Starting GoIPAM server on port %s", cfg.Port)
		if err := e.Start(addr); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server listen failed: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down server...")

	cancel() // スケジューラ停止

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := e.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server gracefully stopped.")
}

