# PING生存確認 & ホスト探索設計書 (Scanner & Discovery Engine)

## 1. 概要とphpIPAMとの比較

phpIPAMでは、外部Cronスクリプト（`pingCheck.php` および `discoveryCheck.php`）を定期実行し、外部コマンド（`fping` または `ping`）をフォークして死活監視や探索を行っています。

GoIPAMでは、**Go言語ネイティブの並行処理（goroutine + チャネルによるワーカープール）**を活用し、外部Cronや外部バイナリに依存せず、バックエンドプロセス内で完結する高速スキャンエンジンを実装しています。

| 項目 | phpIPAM | GoIPAM |
| :--- | :--- | :--- |
| **実行形態** | 外部Cron (`crontab`) + PHP CLIスクリプト | Go内蔵のバックグラウンドゴルーチン + オンデマンドAPI |
| **スキャン方式** | `fping` または OS標準 `ping` コマンドをfork | `pro-bing` による並行ICMP Pingワーカー |
| **並行性** | OSプロセスfork (高負荷) | 軽量Goroutine Worker Pool (最大32並行) |
| **スキャン速度 (/24)**| 5〜30秒 | 1〜3秒 |
| **MACアドレス取得** | SNMPまたはローカルARPテーブル | `/proc/net/arp` 参照 (Linux同一L2環境時) |
| **逆引きDNS** | `gethostbyaddr` | `net.LookupAddr` による並行名前解決 |

---

## 2. スキャンアーキテクチャ

### 2.1 Goroutine ワーカープール
サブネット全体の探索（例: 254ホスト）を行う際、無制限にgoroutineを起動するとOSのファイルディスクリプタやソケットを圧迫するため、セマフォチャネルを用いて**同時実行数（32並行）**を制御しています。

```
[ スキャン対象IPキュー (例: 254件から登録済・DHCP除外済) ]
               │
               ▼
   ┌───────────────────────┐
   │ Worker Pool (Max: 32) │
   │ ┌────────┐ ┌────────┐ │
   │ │Worker 1│ │Worker 2│ │ ...
   │ └────┬───┘ └────┬───┘ │
   └──────┼──────────┼─────┘
          │          │ (ICMP Echo Request / Timeout: 800ms〜1s)
          ▼          ▼
     [ ターゲットホスト群 ]
          │          │
          ▼          ▼
     [ 結果集約 ]
          │
          ├── 応答あり ─► DNS逆引き ─► /proc/net/arp確認 ─► DB更新/検出テーブル追加
          └── タイムアウト ─► Offlineマーク
```

---

## 3. 2つの主要機能詳細

### 3.1 死活監視 (Status Check: `ScanSubnetRegisteredAddresses`)
- **対象**: `ip_addresses` テーブルに登録されている指定サブネットの全IP
- **除外対象**:
  - 管理ステータスが `dhcp` のIPアドレス
  - サブネットのDHCP除外範囲（`dhcp_start_ip` 〜 `dhcp_end_ip`）に含まれるIPアドレス
- **タイムアウト**: 1秒（単体Pingも同様）
- **判定ルール**:
  - ICMP応答あり:
    - `alive_status` = `online`
    - `last_seen` = `now()`
    - `last_checked` = `now()`
  - 応答なし (タイムアウト):
    - `alive_status` = `offline`
    - `last_checked` = `now()`

### 3.2 未登録ホスト探索 (Host Discovery: `DiscoverSubnetHosts`)
- **対象**: サブネットの利用可能範囲（ネットワークアドレスとブロードキャストを除く全IP）
- **除外対象**:
  - 既に `ip_addresses` に登録されているIP
  - サブネットのDHCP除外範囲（`dhcp_start_ip` 〜 `dhcp_end_ip`）に含まれるIP（一時的接続クライアントの誤検知を防止）
- **タイムアウト**: 800ミリ秒
- **事前クリーンアップ（自動パージ）**:
  - 探索開始前に、`discovered_hosts` 内の `status = 'pending'` レコードのうち、既に正式登録済みとなったIPや新しくDHCP除外範囲に入ったIPを自動削除します。
- **判定ルール**:
  - ICMP応答があった場合:
    1. `net.LookupAddr(ip)` により逆引きホスト名を取得
    2. Linux環境の場合、`/proc/net/arp` からMACアドレスを取得
    3. `discovered_hosts` テーブルへ登録（既に存在する場合は `response_time_ms`・`discovered_at` および取得できたホスト名/MACを更新）
- **検出結果の整理（ハイブリッド運用）**:
  - 過去の探索で見つかった未登録ホストの履歴を保持しつつ、UIから複数選択削除（`POST /api/discovered/batch-delete`）または全件クリア（`DELETE /api/subnets/:id/discovered`）を実行できます。

---

## 4. バックグラウンド定期実行とアクセス制御

1. **定期スケジューラ (`StartBackgroundScheduler`)**:
   - デフォルトで **死活監視を15分間隔**（`scan_enabled = true` のサブネット対象）、**未登録ホスト探索を1時間間隔**（`discover_enabled = true` のサブネット対象）で実行します。
   - サーバー内部で直接サービスを呼び出すため、編集パスワード保護が有効な環境でも定期監視は継続します。
2. **オンデマンド実行APIのアクセス制御**:
   - `POST /api/subnets/:id/scan-status`、`POST /api/subnets/:id/discover`、`POST /api/addresses/:id/ping` および検出候補の登録・削除系APIは、編集パスワード保護有効時には編集モード認証（Bearerトークン）が必須となります。

---

## 5. コンテナ環境でのICMPとARPの考慮事項

1. **非特権ICMPソケット**:
   - `docker-compose.yml` にて `sysctls: [ "net.ipv4.ping_group_range=0 2147483647" ]` および `cap_add: [ "NET_RAW" ]` を指定し、コンテナ内でICMP通信を可能にしています（非特権モード失敗時はPrivilegedへフォールバック）。
2. **ARP検知（MACアドレス取得）についての注意**:
   - 通常のDockerブリッジネットワーク（`goipam-network`）や macOS / Windows の Docker Desktop 環境では、コンテナと物理LANが異なるL2セグメントとなるため、コンテナ内の `/proc/net/arp` に対象端末のMACアドレスは載りません（ICMP Ping自体はルーティング経由で到達します）。
   - Linuxサーバー上で同一L2セグメントのMACアドレスまで自動取得したい場合は、`docker-compose.yml` で `network_mode: "host"` を利用する構成が必要です。
3. **ホスト名逆引きについての注意**:
   - `net.LookupAddr` はコンテナが参照するDNSサーバーのPTRレコードに依存します。逆引きDNSが設定されていない機器はホスト名が空欄となるため、必要に応じて登録・編集モーダルから手動入力してください。
