# Sourced by scripts/ci.sh and scripts/pnpm-install.sh. sluicy's worker and gate (a launchd or systemd job)
# get a bare PATH, so put this machine's Node 24 on it: Homebrew, then nvm's .nvmrc version, then fnm's
# default (prepended in turn, so the last one found wins), and run pnpm at the version package.json pins
# (packageManager) through corepack when it is there.
_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for _d in /opt/homebrew/bin /usr/local/bin "$HOME/.nvm/versions/node/v$(cat "$_root/.nvmrc" 2> /dev/null)/bin" \
          "$HOME/.local/share/fnm/aliases/default/bin"; do
  [ -d "$_d" ] && PATH="$_d:$PATH"
done
export PATH
unset _d _root
if command -v corepack > /dev/null; then
  pnpm() { COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm "$@"; }
fi
