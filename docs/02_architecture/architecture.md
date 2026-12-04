# システムアーキテクチャ設計書 (System Architecture)

## 1. システム構成概要

GoIPAMは、3つの主要コンテナ（PostgreSQL, Go Backend API + Scanner Worker, React SPA Frontend）から構成されるコンテナベースのアーキテクチャを採用しています。

```
                    [ ユーザーのブラウザ ]
                              │
                    HTTP:8080 │ (Frontend コンテナ Port 80 へマップ)
                              ▼
        ┌───────────────────────────────────────────┐
        │       Frontend Container (Nginx)          │
        │  - React 18 + Vite + Tailwind CSS SPA     │
        │  - /api/* は Backend へリバースプロキシ     │
        └─────────────────────┬─────────────────────┘
                              │
                    HTTP:8080 │ (内部ネットワーク)
                              ▼
        ┌───────────────────────────────────────────┐
        │       Backend Container (Go / Echo)       │
        │  ┌─────────────────────────────────────┐  │
        │  │ Auth Middleware (RequireEditMode)   │  │
        │  └──────────────────┬──────────────────┘  │
        │                     ▼                     │
        │  ┌─────────────────────────────────────┐  │
        │  │ REST API Handlers (Echo Framework)  │  │
        │  └──────────────────┬──────────────────┘  │
        │                     ▼                     │
        │  ┌─────────────────────────────────────┐  │
        │  │ Services (IPAM / Auth / Scanner)    │  │
        │  │ - CIDR計算・空きIP検出・Auth検証    │  │
        │  │ - Background Scanner & Discovery    │  │
        │  │   (Goroutine Pool / ICMP Ping)      │  │
        │  └──────────────────┬──────────────────┘  │
        │                     ▼ (GORM)              │
        └─────────────────────┼─────────────────────┘
                              │
                    TCP:5432  │
                              ▼
        ┌───────────────────────────────────────────┐
        │       Database Container (PostgreSQL 16)  │
        │  - Volumeマウントによるデータ永続化          │
        └───────────────────────────────────────────┘
```

---

## 2. コンポーネント詳細

### 2.1 Backend (Go)
- **言語/バージョン**: Go 1.26+（Docker ビルドは `golang:alpine` マルチステージビルド）
- **フレームワーク**: Echo v4
- **ORM**: GORM (PostgreSQL Driver)
- **主要パッケージと機能**:
  - **Middleware (`middleware/auth.go`)**:
    - `RequireEditMode`: `app_settings.auth_enabled` が `true` のとき、変更・削除・スキャン系エンドポイントに対して `Authorization: Bearer <token>` を検証する。`auth_enabled` が `false`（認証スキップまたは解除済み）の場合は常に編集モードとして全リクエストを通過させる。
  - **Handlers (`handlers/`)**:
    - サブネット管理（`subnet_handler.go`）、IPアドレス台帳管理（`ip_address_handler.go`）、スキャン・検出ホスト操作（`scanner_handler.go`）、認証・モード管理（`auth_handler.go`）、IP登録・修正・削除依頼（`request_handler.go`）。
  - **Services (`services/`)**:
    - **IPAM Calculation Engine (`ipam_service.go`)**: CIDR解析（`net` パッケージ）、IP範囲計算、DHCP範囲判定、空きIP検出アルゴリズム。
    - **Auth Service (`auth_service.go`)**: bcrypt によるパスワードハッシュ化、HMAC-SHA256 + パスワード指紋（`pwd_fp`）付き署名トークン生成・検証（有効期限24時間、パスワード変更/解除で既存トークン即時失効）。
    - **Scanner Worker Engine (`scanner_service.go`)**:
      - オンデマンドPing（APIトリガー）
      - 定期実行バックグラウンドワーカー（goroutine + ticker）
      - 同時実行数を制御するワーカープール（最大32並行、セマフォチャネル）による高速ICMP Ping。
      - コンテナの `cap_add: [NET_RAW]` と `net.ipv4.ping_group_range` を利用したICMPソケット通信。

### 2.2 Frontend (React SPA)
- **ビルドツール**: Vite
- **UIライブラリ**: React 18 + TypeScript
- **スタイリング**: Tailwind CSS
- **アイコン**: Lucide React
- **HTTPクライアント**: Axios（リクエストインターセプターで Bearer トークン自動付与、401 `EDIT_MODE_REQUIRED` 応答時に自動ロック・認証モーダル起動）
- **Webサーバー**: Nginx Alpine（静的ファイル配信および `/api/` へのリバースプロキシ）

### 2.3 Database (PostgreSQL)
- **バージョン**: PostgreSQL 16 Alpine
- **永続化**: Dockerボリュームマウント (`postgres_data:/var/lib/postgresql/data`)
- **マイグレーション**: GORM AutoMigrate により起動時に5テーブル（`subnets`, `ip_addresses`, `discovered_hosts`, `ip_requests`, `app_settings`）を自動適用。

---

## 3. ネットワークとセキュリティ設計

### 3.1 Docker Network
- コンテナ間通信は専用のブリッジネットワーク (`goipam-network`) を介して実施。
- ポート公開構成:
  - Frontend: ホスト `${PORT:-8080}` → コンテナ `80` (`http://localhost:8080`)
  - Backend: 内部ネットワーク `8080` のみ（Frontend の Nginx `/api/` プロキシ経由でアクセス）
  - PostgreSQL: 内部ネットワーク `5432` のみ

### 3.2 ICMP Ping とコンテナ権限
- コンテナ内からICMP Pingを送信するため、Docker Composeにて以下を付与:
  ```yaml
  cap_add:
    - NET_RAW
  sysctls:
    - net.ipv4.ping_group_range=0 2147483647
  ```
  これにより、非特権ICMPソケット（および必要時のRawフォールバック）を安全に利用可能。

### 3.3 編集保護（読み取りモード / 編集モード）と推奨ネットワーク運用
- **アプリケーション層保護（オプション）**:
  - 初回起動時セットアップ（またはヘッダーのセキュリティ設定）で編集用パスワードを設定すると、通常アクセスが「読み取り専用モード」となり、変更・スキャン・依頼承認はパスワード認証後に発行されるトークン必須となる。
  - パスワードを設定しない（スキップする）場合は常に編集モードとして動作する。
- **インフラ層での保護推奨**:
  - GoIPAMは社内LANやVPN環境での運用を前提としているため、インターネットへ直接公開せず、VPN（WireGuard / Tailscale 等）内での稼働や、前段のリバースプロキシ（Nginx `allow` / `deny` 等）によるアクセス元IP制限との併用を推奨する。
