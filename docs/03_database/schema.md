# データベース物理設計書 (Database Schema Design)

## 1. 概要
- **DBMS**: PostgreSQL 16
- **文字コード**: UTF-8
- **タイムゾーン**: UTC (または JST)

---

## 2. ER図 (Entity Relationship Diagram)

```mermaid
erDiagram
    subnets ||--o{ ip_addresses : "contains"
    subnets ||--o{ discovered_hosts : "detects"
    subnets ||--o{ ip_requests : "receives"

    subnets {
        bigint id PK
        varchar cidr UK "CIDR表記 (例: 192.168.1.0/24)"
        varchar name "サブネット名"
        text description "詳細説明"
        integer vlan_id "VLAN ID (任意)"
        boolean scan_enabled "定期死活監視フラグ"
        boolean discover_enabled "定期探索フラグ"
        varchar dhcp_start_ip "DHCP除外範囲の開始IP"
        varchar dhcp_end_ip "DHCP除外範囲の終了IP"
        varchar network_address "ネットワークアドレス"
        varchar broadcast_address "ブロードキャストアドレス"
        varchar mask "サブネットマスク"
        integer total_hosts "利用可能ホスト総数"
        timestamp created_at
        timestamp updated_at
    }

    ip_addresses {
        bigint id PK
        bigint subnet_id FK "所属サブネットID"
        varchar ip_address "IPアドレス (例: 192.168.1.50)"
        varchar status "ステータス (active, reserved, dhcp, offline)"
        varchar alive_status "死活ステータス (online, offline, unknown)"
        varchar hostname "ホスト名 (FQDN)"
        varchar mac_address "MACアドレス"
        text description "用途・備考"
        varchar owner "所有者・管理者"
        timestamp last_seen "最終生存確認日時"
        timestamp last_checked "最終チェック日時"
        timestamp created_at
        timestamp updated_at
    }

    discovered_hosts {
        bigint id PK
        bigint subnet_id FK "検出先サブネットID"
        varchar ip_address "検出されたIPアドレス"
        varchar mac_address "MACアドレス (取得時)"
        varchar hostname "逆引きホスト名 (取得時)"
        double_precision response_time_ms "Ping応答時間 (ms)"
        varchar status "状態 (pending, registered, ignored)"
        timestamp discovered_at "検出日時"
        timestamp created_at
        timestamp updated_at
    }

    ip_requests {
        bigint id PK
        bigint subnet_id FK "対象サブネットID"
        varchar request_type "依頼種別 (create, update, delete)"
        bigint target_address_id "対象IPアドレスID (update/delete時)"
        varchar requested_ip "希望または対象IPアドレス"
        varchar status "希望または変更後ステータス"
        varchar hostname "ホスト名"
        varchar mac_address "MACアドレス"
        varchar requester_name "依頼者名"
        varchar owner "担当者"
        text description "用途・変更メモ・削除理由"
        varchar request_status "状態 (pending, rejected - 承認時削除)"
        text reject_reason "却下理由"
        timestamp created_at
        timestamp updated_at
    }

    app_settings {
        bigint id PK "シングルトン (ID=1)"
        boolean auth_initialized "初期セットアップ済みフラグ"
        boolean auth_enabled "編集パスワード保護有効フラグ"
        varchar password_hash "bcryptハッシュ"
        varchar token_secret "HMAC署名鍵"
        timestamp updated_at
    }
```

---

## 3. テーブル詳細定義

### 3.1 `subnets` テーブル (サブネット)
| カラム名 | データ型 | NULL | 初期値 | 説明 |
| :--- | :--- | :---: | :--- | :--- |
| `id` | BIGSERIAL | NO | (自動) | サブネットID (主キー) |
| `cidr` | VARCHAR(18) | NO | | CIDR表記 (ユニーク) |
| `name` | VARCHAR(100) | NO | | サブネット識別名 |
| `description` | TEXT | YES | NULL | 説明・メモ |
| `vlan_id` | INTEGER | YES | NULL | VLAN番号 (任意) |
| `scan_enabled` | BOOLEAN | NO | true | 定期死活Pingを実行するか |
| `discover_enabled`| BOOLEAN | NO | true | 定期ホスト探索を実行するか |
| `dhcp_start_ip` | VARCHAR(15) | YES | NULL | DHCP除外範囲の開始IP (探索・死活監視対象外) |
| `dhcp_end_ip`   | VARCHAR(15) | YES | NULL | DHCP除外範囲の終了IP (探索・死活監視対象外) |
| `network_address`| VARCHAR(15) | NO | | ネットワークアドレス (自動計算) |
| `broadcast_address`| VARCHAR(15)| NO | | ブロードキャストアドレス (自動計算) |
| `mask` | VARCHAR(15) | NO | | サブネットマスク (自動計算) |
| `total_hosts` | INTEGER | NO | 0 | 利用可能ホスト総数 (自動計算) |
| `created_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 作成日時 |
| `updated_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 更新日時 |

- **インデックス**:
  - `idx_subnets_cidr`: UNIQUE (`cidr`)

---

### 3.2 `ip_addresses` テーブル (IPアドレス割り当て台帳)
| カラム名 | データ型 | NULL | 初期値 | 説明 |
| :--- | :--- | :---: | :--- | :--- |
| `id` | BIGSERIAL | NO | (自動) | IPアドレスID (主キー) |
| `subnet_id` | BIGINT | NO | | 所属サブネットID (外部キー) |
| `ip_address` | VARCHAR(15) | NO | | IPv4アドレス |
| `status` | VARCHAR(20) | NO | 'active' | 管理ステータス (`active`, `reserved`, `dhcp`, `offline`) |
| `alive_status` | VARCHAR(20) | NO | 'unknown'| 死活ステータス (`online`, `offline`, `unknown`) |
| `hostname` | VARCHAR(255) | YES | NULL | ホスト名・DNS名 |
| `mac_address` | VARCHAR(20) | YES | NULL | MACアドレス |
| `description` | TEXT | YES | NULL | 用途・メモ |
| `owner` | VARCHAR(100) | YES | NULL | 所有者・担当部署 |
| `last_seen` | TIMESTAMPTZ | YES | NULL | 最後にPing応答があった日時 |
| `last_checked` | TIMESTAMPTZ | YES | NULL | 最後に死活チェックした日時 |
| `created_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 登録日時 |
| `updated_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 更新日時 |

- **外部キー**:
  - `fk_ip_addresses_subnet`: `subnet_id` REFERENCES `subnets(id)` ON DELETE CASCADE
- **インデックス**:
  - `idx_ip_addresses_subnet_ip`: UNIQUE (`subnet_id`, `ip_address`)

---

### 3.3 `discovered_hosts` テーブル (未登録の検出ホスト候補)
| カラム名 | データ型 | NULL | 初期値 | 説明 |
| :--- | :--- | :---: | :--- | :--- |
| `id` | BIGSERIAL | NO | (自動) | 検出ID (主キー) |
| `subnet_id` | BIGINT | NO | | 検出先サブネットID (外部キー) |
| `ip_address` | VARCHAR(15) | NO | | 応答があった未登録IP |
| `mac_address` | VARCHAR(20) | YES | NULL | 取得できたMACアドレス |
| `hostname` | VARCHAR(255) | YES | NULL | 逆引きDNSホスト名 |
| `response_time_ms`| DOUBLE PRECISION | YES | NULL | Ping応答時間 (ミリ秒) |
| `status` | VARCHAR(20) | NO | 'pending' | 候補状態 (`pending`, `registered`, `ignored`) |
| `discovered_at`| TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 検出日時 |
| `created_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 作成日時 |
| `updated_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 更新日時 |

- **外部キー**:
  - `fk_discovered_hosts_subnet`: `subnet_id` REFERENCES `subnets(id)` ON DELETE CASCADE
- **インデックス**:
  - `idx_discovered_hosts_subnet_ip`: UNIQUE (`subnet_id`, `ip_address`)

---

### 3.4 `ip_requests` テーブル (IP登録・修正・削除依頼)
| カラム名 | データ型 | NULL | 初期値 | 説明 |
| :--- | :--- | :---: | :--- | :--- |
| `id` | BIGSERIAL | NO | (自動) | 依頼ID (主キー) |
| `subnet_id` | BIGINT | NO | | 対象サブネットID (外部キー) |
| `request_type` | VARCHAR(20) | NO | 'create' | 依頼種別 (`create`, `update`, `delete`) |
| `target_address_id` | BIGINT | YES | NULL | 対象 `ip_addresses.id` (`update` / `delete` 時) |
| `requested_ip` | VARCHAR(15) | YES | '' | 希望IP（`create`で空文字ならおまかせ）または対象IP |
| `status` | VARCHAR(20) | NO | 'active' | 希望・変更後管理ステータス (`active`, `reserved`, `dhcp`, `offline`) |
| `hostname` | VARCHAR(255) | YES | NULL | ホスト名 |
| `mac_address` | VARCHAR(20) | YES | NULL | MACアドレス |
| `requester_name` | VARCHAR(100) | NO | | 依頼者名 |
| `owner` | VARCHAR(100) | YES | NULL | 担当者・部署 |
| `description` | TEXT | YES | NULL | 用途・依頼メモ・削除理由 |
| `request_status` | VARCHAR(20) | NO | 'pending' | 依頼ステータス (`pending`, `rejected` ※承認時はレコード削除) |
| `reject_reason` | TEXT | YES | NULL | 却下理由メモ |
| `created_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 作成日時 |
| `updated_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 更新日時 |

- **外部キー**:
  - `fk_ip_requests_subnet`: `subnet_id` REFERENCES `subnets(id)` ON DELETE CASCADE
- **インデックス**:
  - `idx_ip_requests_subnet_id`: (`subnet_id`)
  - `idx_ip_requests_type`: (`request_type`)
  - `idx_ip_requests_target`: (`target_address_id`)
  - `idx_ip_requests_status`: (`request_status`)

---

### 3.5 `app_settings` テーブル (アプリ設定・編集保護)
| カラム名 | データ型 | NULL | 初期値 | 説明 |
| :--- | :--- | :---: | :--- | :--- |
| `id` | BIGINT | NO | 1 | シングルトンレコードID |
| `auth_initialized` | BOOLEAN | NO | false | 初回セットアップ完了フラグ |
| `auth_enabled` | BOOLEAN | NO | false | 編集パスワード保護が有効か（false時は常時編集モード） |
| `password_hash` | VARCHAR(255) | YES | '' | bcryptハッシュ化された編集用パスワード |
| `token_secret` | VARCHAR(64) | YES | '' | 編集トークン署名用ランダムシークレット |
| `updated_at` | TIMESTAMPTZ | NO | CURRENT_TIMESTAMP | 更新日時 |

