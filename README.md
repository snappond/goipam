# GoIPAM (Lightweight Go-based IP Address Management)

phpIPAMのコア機能に焦点を絞ってトレースした、Go言語 + React SPA による軽量・高速・ポータブルなIPアドレス管理システムです。
Docker Composeでワンコマンド起動できます。

---

## 🌟 主な機能

1. **IPv4 サブネット管理 (フラット構造)**
   - CIDR（例: `192.168.1.0/24`）の登録と自動計算（ネットワーク・マスク・ブロードキャスト・総ホスト数）
   - サブネットごとの使用率・空きホスト数のリアルタイム可視化
   - 「最初の空きIP（First Available IP）」の自動検出・サジェスト

2. **IPアドレス台帳管理**
   - サブネット内のIP割り当て・編集（ホスト名、MACアドレス、ステータス、担当者、用途メモ）
   - ステータス管理（`Active`, `Reserved`, `DHCP`, `Offline`）
   - サブネット単位の **DHCP除外範囲** 設定（自動探索・死活監視・空きIP提案から除外）

3. **PING死活確認 & ホスト自動探索 (Scanner Engine)**
   - **オンデマンド実行**:
     - 単一IPの即時Ping測定
     - サブネット登録済み全IPの一括死活確認（並行Ping）
     - 未登録ホストの自動探索（サブネット全域をPing走査）
   - **定期バックグラウンド監視**:
     - GoのGoroutineワーカープールがバックグラウンドで定期的に死活確認と探索を実行
   - **未登録ホストの検知 & ワンクリック登録 / 一括整理**:
     - 応答のあった未登録IPを検知し、逆引きDNSやARPからホスト情報を取得してリスト化。ボタン1つで台帳に正式登録、複数選択削除・全件クリアが可能。

4. **編集保護（オプション）& IP登録・修正・削除依頼ワークフロー**
   - **初期セットアップ（スキップ可能）**: 初回起動時に編集パスワードを設定して「読み取りモード」を有効にするか、スキップして認証なし（常に編集モード）で使うかを選択できます（後からヘッダーの設定より切り替え可能）。
   - **IP登録・修正・削除依頼 & 承認**: パスワード有効時の読み取りモードからは、新規登録（希望IP指定または「空きIPおまかせ」）・修正・削除の依頼を管理者へ送信でき、編集モードで承認すると台帳へ反映されるとともに依頼レコードは自動削除されます。

---

## 🏗 システム構成

- **フロントエンド**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Nginx
- **バックエンド**: Go 1.22+, Echo v4, GORM
- **データベース**: PostgreSQL 16
- **コンテナ基盤**: Docker / Docker Compose

---

## 🚀 クイックスタート

### 1. 起動前の設定（任意）

Docker と Docker Compose v2 が利用できる環境で、リポジトリを取得してディレクトリに移動します。

```bash
git clone https://github.com/snappond/goipam.git
cd goipam
```

初期値のまま試す場合は、次の手順へ進んでください。公開ポートやデータベース接続情報を変更する場合は、`.env.example` を `.env` にコピーして編集します。`.env` はGit管理対象外です。

```bash
cp .env.example .env
```

設定項目の詳細は「[Docker Composeの構成とオプション](#docker-composeの構成とオプション)」を参照してください。

### 2. 起動

リポジトリ直下で実行します。初回はイメージのビルドとダウンロードが行われます。

```bash
docker compose up -d --build
```

起動状態は次のコマンドで確認できます。

```bash
docker compose ps
docker compose logs -f
```

### 3. 初回セットアップとアクセス

ブラウザで [http://localhost:8787](http://localhost:8787) を開くと、GoIPAMの初期セットアップ画面が表示されます。編集用パスワードを設定するか、認証なしで使うかを選んでください。

- **編集用パスワードを設定**: 4文字以上のパスワードを設定します。通常は読み取り専用になり、編集やスキャンの際にパスワードで編集モードに切り替えます。複数人で利用する場合に推奨します。
- **スキップ**: 認証なしで常に編集できます。信頼できる閉じたネットワークでの個人利用向けです。

初期設定はデータベースに保存され、コンテナを再起動しても維持されます。APIの稼働確認には次のURLを利用できます。

- **Web UI**: [http://localhost:8787](http://localhost:8787)
- **API ヘルスチェック**: [http://localhost:8787/api/health](http://localhost:8787/api/health)

### 4. 停止・再起動・データ削除

コンテナを停止して削除します。データベースの内容は名前付きボリュームに残ります。

```bash
docker compose down
```

再起動する場合:

```bash
docker compose up -d
```

データを含めて完全に初期化する場合は、次のコマンドを実行します。**IP台帳や設定も削除され、元に戻せません。**

```bash
docker compose down -v
```

## 🐳 Docker Composeの構成とオプション

Composeは `db`、`backend`、`frontend` の3サービスを起動します。ホスト側の公開ポートやデータベース情報は、リポジトリ直下の `.env` で変更できます（未設定時は記載の初期値を使用）。

| 変数 | 初期値 | 用途 |
| --- | --- | --- |
| `PORT` | `8787` | Web UI/APIを公開するホスト側ポート。コンテナ内のNginxはポート80で待ち受けます。 |
| `DB_USER` | `postgres` | PostgreSQLのユーザー名 |
| `DB_PASSWORD` | `postgres` | PostgreSQLのパスワード。共有・本番環境では必ず変更してください。 |
| `DB_NAME` | `goipam` | PostgreSQLのデータベース名 |

たとえばホストのポートを8880に変えるには、`.env` に `PORT=8880` を設定します。アクセス先は `http://localhost:8880` になります。ポートが他のアプリケーションと競合する場合も、同様に空いているポートを指定してください。

`DB_USER`、`DB_PASSWORD`、`DB_NAME` はPostgreSQLデータディレクトリの初期化時に使われます。既に `postgres_data` ボリュームが作成されている場合、`.env` を変更しても既存DBのユーザー・パスワード・データベース名は変更されません。

Composeの主な設定:

- **`db`**: PostgreSQL 16 Alpine。データは `postgres_data` ボリュームに保存され、DBのヘルスチェックが成功してからバックエンドが起動します。DBポート5432はホストに公開されません。
- **`backend`**: Go APIとバックグラウンドスキャナー。内部ネットワークのポート8080で待ち受けます。ホストには直接公開せず、フロントエンドのNginx経由でAPIへ接続します。ICMPスキャンのため `NET_RAW` capability と `ping_group_range` を設定しています。
- **`frontend`**: NginxでWeb UIを配信し、`/api/` をバックエンドへ中継します。ホスト側の `${PORT}` をコンテナのポート80に割り当てます。
- **再起動ポリシー**: 3サービスとも `unless-stopped` のため、明示的に停止しない限りDocker起動時などに再起動します。
- **ネットワーク**: コンテナ間通信には専用の `goipam-network` を使用します。

> 初期値のDBパスワードはローカルで試すためのものです。信頼できないネットワークに公開しないでください。共有環境では `.env` のDBパスワードを変更し、初回画面で編集用パスワードを設定したうえで、VPNやファイアウォールなどでアクセスを制限してください。

---

## 📂 ディレクトリ構成

```text
goipam/
├── docker-compose.yml              # DB, Backend, Frontend 統合定義
├── .env.example                    # 環境変数テンプレート
├── docs/                           # 設計ドキュメント一式
│   ├── 01_requirements/            # 要件定義書
│   ├── 02_architecture/            # システムアーキテクチャ設計書
│   ├── 03_database/                # DB物理設計書・ER図
│   ├── 04_api/                     # REST API仕様書
│   └── 05_scanner/                 # PING生存確認 & ホスト探索設計書
├── backend/                        # Go API サーバー & スキャナー
│   ├── Dockerfile
│   ├── main.go
│   ├── config/                     # 環境変数設定
│   ├── database/                   # DB接続 & マイグレーション
│   ├── models/                     # GORMエンティティ定義
│   ├── services/                   # CIDR計算 & 並行Pingスキャナー
│   └── handlers/                   # REST APIハンドラー
└── frontend/                       # React SPA
    ├── Dockerfile
    ├── nginx.conf                  # Nginx配信 & APIプロキシ
    ├── src/
    │   ├── api/                    # APIクライアント
    │   ├── components/             # UIコンポーネント群
    │   └── types/                  # 型定義
    └── package.json
```

---

## 📄 設計ドキュメント
詳細な設計仕様は `docs/` 配下を参照してください：
- [要件定義書](docs/01_requirements/requirements.md)
- [システムアーキテクチャ設計書](docs/02_architecture/architecture.md)
- [データベース物理設計書](docs/03_database/schema.md)
- [REST API仕様書](docs/04_api/api_specification.md)
- [PING生存確認 & ホスト探索設計書](docs/05_scanner/scanner_design.md)

