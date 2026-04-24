#!/usr/bin/env bash
# capture-enjine-test-stall.sh
#
# Purpose: enjine-test が応答停止 (504 Gateway Time-out) した時に、
#          systemctl restart する **前に** 必ず実行して証拠を採取するスクリプト。
#
# 背景:
#   2026-04-06 18:03 にtest環境がプロセスごとハング。SIGTERM不能、1.2GB peak。
#   restart で即復旧したが、コード側の根本原因が特定できなかった。
#   理由: restart 前に process / socket / strace 等の証拠を取らなかったため。
#
# 使い方 (root権限必須):
#   sudo /var/www/enjine-test/scripts/ops/capture-enjine-test-stall.sh
#
# 出力先:
#   /tmp/enjine-test-stall-YYYYmmdd-HHMMSS/
#
# 採取後にrestart:
#   sudo systemctl restart enjine-test

set -uo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "ERROR: must run as root (sudo)" >&2
  exit 1
fi

ts=$(date +%Y%m%d-%H%M%S)
out="/tmp/enjine-test-stall-${ts}"
mkdir -p "$out"
echo "Capturing to: $out"

# 1. プロセス情報
pid=$(systemctl show enjine-test --property=MainPID --value)
echo "MainPID: $pid" | tee "$out/01_main_pid.txt"

if [[ "$pid" != "0" && -d "/proc/$pid" ]]; then
  echo "=== child processes ===" > "$out/02_processes.txt"
  pgrep -P "$pid" -af next-server >> "$out/02_processes.txt" 2>&1 || true
  ps -ef | grep -E "next-server|enjine-test" | grep -v grep >> "$out/02_processes.txt" 2>&1 || true

  echo "=== top -H (threads) ===" > "$out/03_top_threads.txt"
  top -H -b -n1 -p "$pid" >> "$out/03_top_threads.txt" 2>&1 || true

  echo "=== ps -L (per-thread) ===" > "$out/04_ps_threads.txt"
  ps -Lp "$pid" -o pid,tid,stat,pcpu,pmem,rss,vsz,wchan:32,comm >> "$out/04_ps_threads.txt" 2>&1 || true

  echo "=== /proc/$pid/status ===" > "$out/05_proc_status.txt"
  cat "/proc/$pid/status" >> "$out/05_proc_status.txt" 2>&1 || true

  echo "=== /proc/$pid/limits ===" > "$out/06_proc_limits.txt"
  cat "/proc/$pid/limits" >> "$out/06_proc_limits.txt" 2>&1 || true

  echo "=== /proc/$pid/io ===" > "$out/07_proc_io.txt"
  cat "/proc/$pid/io" >> "$out/07_proc_io.txt" 2>&1 || true

  echo "=== open file descriptors (count) ===" > "$out/08_fd_count.txt"
  ls -1 "/proc/$pid/fd" 2>/dev/null | wc -l >> "$out/08_fd_count.txt" || true

  echo "=== /proc/$pid/net/tcp summary ===" > "$out/09_tcp_summary.txt"
  cat "/proc/$pid/net/tcp" 2>/dev/null | wc -l >> "$out/09_tcp_summary.txt" || true
else
  echo "WARN: /proc/$pid not accessible (process may already be gone)"
fi

# 2. ソケット情報
echo "=== ss -tanp grep 3037 ===" > "$out/10_sockets.txt"
ss -tanp 2>/dev/null | grep 3037 >> "$out/10_sockets.txt" || true

# 3. アプリケーション応答性
echo "=== curl http://127.0.0.1:3037/ (max 5s) ===" > "$out/11_curl_root.txt"
time curl -m 5 -I http://127.0.0.1:3037/ >> "$out/11_curl_root.txt" 2>&1 || true

# 4. systemd 状態
systemctl status enjine-test --no-pager > "$out/12_systemd_status.txt" 2>&1 || true

# 5. 直近のログ
journalctl -u enjine-test --since "5 minutes ago" --no-pager > "$out/13_journal_recent.txt" 2>&1 || true

# 6. nginx の最近のエラーログ
tail -n 200 /var/log/nginx/error.log > "$out/14_nginx_error_tail.txt" 2>&1 || true
tail -n 200 /var/log/nginx/access.log > "$out/15_nginx_access_tail.txt" 2>&1 || true

# 7. 全体メモリ・ロード
free -m > "$out/16_free_memory.txt" 2>&1 || true
uptime > "$out/17_uptime.txt" 2>&1 || true

# 8. strace 10秒採取（オプション・一番重要）
if [[ "$pid" != "0" && -d "/proc/$pid" ]]; then
  echo "=== strace 10 sec (background) ==="
  timeout 10 strace -f -tt -p "$pid" -o "$out/18_strace.txt" 2>"$out/18_strace.err" || true
fi

# 9. 圧縮
cd /tmp
tar czf "enjine-test-stall-${ts}.tar.gz" "enjine-test-stall-${ts}"

echo ""
echo "================================================"
echo "Capture complete: /tmp/enjine-test-stall-${ts}.tar.gz"
echo "Now you can safely restart:"
echo "  sudo systemctl restart enjine-test"
echo "================================================"
