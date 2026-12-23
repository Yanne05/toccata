#!/bin/bash
# Installe Toccata comme service macOS : démarrage à l'ouverture de session,
# relance automatique en cas d'arrêt. Usage : service-macos.sh install | uninstall
set -euo pipefail

LABEL="local.toccata"
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
# macOS interdit aux services l'accès au dossier Documents : ils exécutent une copie.
TARGET="$HOME/Library/Application Support/Toccata"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/toccata.log"
DOMAIN="gui/$(id -u)"
PORT=3000

stop() {
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  for _ in {1..20}; do launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1 || return 0; sleep 0.5; done
}

case "${1:-}" in
  install)
    cd "$PROJECT"
    npm run build
    stop
    if lsof -iTCP:$PORT -sTCP:LISTEN -P -n; then
      echo "Le port $PORT est déjà utilisé par le programme ci-dessus. Arrêtez-le, puis recommencez." >&2
      exit 1
    fi
    mkdir -p "$TARGET" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    rm -rf "$TARGET/dist"
    cp -R dist package.json package-lock.json "$TARGET/"
    (cd "$TARGET" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
    cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$(command -v node)</string>
    <string>--enable-source-maps</string>
    <string>$TARGET/dist/server/index.js</string>
  </array>
  <key>WorkingDirectory</key><string>$TARGET</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NODE_ENV</key><string>production</string>
    <key>PORT</key><string>$PORT</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>5</integer>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
    plutil -lint "$PLIST"
    launchctl bootstrap "$DOMAIN" "$PLIST"
    for _ in {1..20}; do
      if curl -fsS "http://localhost:$PORT/healthz" 2>/dev/null; then echo; echo "Toccata répond sur http://localhost:$PORT"; exit 0; fi
      sleep 0.5
    done
    echo "Le service ne répond pas. Journal : $LOG" >&2
    exit 1
    ;;
  uninstall)
    stop
    rm -rf "$PLIST" "$TARGET"
    echo "Service retiré."
    ;;
  *)
    echo "Usage : $0 install | uninstall" >&2
    exit 2
    ;;
esac
