#!/usr/bin/env bash
# Encrypted backup of the local settings that never enter git: the repo's .env and the AWS CLI
# config and credentials files (where the keys behind AWS_PROFILE live).
#
#   npm run backup-env -- backup <out-dir>              writes <out-dir>/gallery-env-<timestamp>.tar.gz.enc
#   npm run backup-env -- restore <backup-file> <dir>   decrypts into <dir>, which must be new or empty
#   npm run backup-env -- list <backup-file>            lists the files in a backup
#
# The archive is encrypted with AES-256-CBC and PBKDF2. openssl asks for the passphrase, or reads it
# from the BACKUP_ENV_PASSPHRASE environment variable when set. Restore never overwrites anything:
# copy the files you need from <dir> yourself. <out-dir> must be outside the repository.
#
# AWS files: $AWS_CONFIG_FILE and $AWS_SHARED_CREDENTIALS_FILE, else ~/.aws/config and
# ~/.aws/credentials. Missing files are skipped with a note.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
# npm runs root scripts from the repo root; INIT_CWD is where the user typed the command.
user_cwd="${INIT_CWD:-$PWD}"

usage() {
  sed -n '5,7p' "${BASH_SOURCE[0]}" | sed 's/^#   //' >&2
  exit 2
}

die() {
  echo "backup-env: $*" >&2
  exit 1
}

# Resolves a path the user typed against the directory they typed it in.
user_path() {
  case "$1" in
    /*) printf '%s\n' "$1" ;;
    *) printf '%s\n' "$user_cwd/$1" ;;
  esac
}

openssl_pass_args() {
  if [[ -n "${BACKUP_ENV_PASSPHRASE:-}" ]]; then
    printf '%s\n' "-pass" "env:BACKUP_ENV_PASSPHRASE"
  fi
}

decrypt() {
  local pass_args=()
  while IFS= read -r arg; do pass_args+=("$arg"); done < <(openssl_pass_args)
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$1" ${pass_args[@]+"${pass_args[@]}"}
}

cmd_backup() {
  [[ $# -eq 1 ]] || usage
  local out_dir
  out_dir="$(user_path "$1")"
  [[ -d "$out_dir" ]] || die "output directory does not exist: $1"
  out_dir="$(cd "$out_dir" && pwd -P)"
  case "$out_dir/" in
    "$repo_root"/*) die "output directory must be outside the repository" ;;
  esac

  umask 077
  staging="$(mktemp -d)"
  trap 'rm -rf "$staging"' EXIT
  mkdir -p "$staging/repo" "$staging/aws"

  local count=0
  if [[ -f "$repo_root/.env" ]]; then
    cp "$repo_root/.env" "$staging/repo/.env"
    count=$((count + 1))
  else
    echo "note: no .env in the repository, skipped" >&2
  fi
  local aws_config="${AWS_CONFIG_FILE:-$HOME/.aws/config}"
  local aws_credentials="${AWS_SHARED_CREDENTIALS_FILE:-$HOME/.aws/credentials}"
  if [[ -f "$aws_config" ]]; then
    cp "$aws_config" "$staging/aws/config"
    count=$((count + 1))
  else
    echo "note: no AWS config file, skipped" >&2
  fi
  if [[ -f "$aws_credentials" ]]; then
    cp "$aws_credentials" "$staging/aws/credentials"
    count=$((count + 1))
  else
    echo "note: no AWS credentials file, skipped" >&2
  fi
  [[ $count -gt 0 ]] || die "nothing to back up"

  local out_file
  out_file="$out_dir/gallery-env-$(date +%Y%m%d-%H%M%S).tar.gz.enc"
  [[ ! -e "$out_file" ]] || die "already exists, try again in a second: $out_file"
  local pass_args=()
  while IFS= read -r arg; do pass_args+=("$arg"); done < <(openssl_pass_args)
  tar -czf - -C "$staging" repo aws |
    openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 -out "$out_file" ${pass_args[@]+"${pass_args[@]}"}
  chmod 600 "$out_file"
  echo "backed up $count file(s) to $out_file"
}

cmd_restore() {
  [[ $# -eq 2 ]] || usage
  local in_file target
  in_file="$(user_path "$1")"
  target="$(user_path "$2")"
  [[ -f "$in_file" ]] || die "backup file not found: $1"
  if [[ -e "$target" ]]; then
    [[ -d "$target" && -z "$(ls -A "$target")" ]] || die "target must be a new or empty directory: $2"
  fi
  umask 077
  mkdir -p "$target"
  decrypt "$in_file" | tar -xzf - -C "$target"
  echo "restored into $target:"
  (cd "$target" && find . -type f | sed 's|^\./|  |' | sort)
  echo "copy repo/.env to the repository root and aws/* to ~/.aws/ yourself"
}

cmd_list() {
  [[ $# -eq 1 ]] || usage
  local in_file
  in_file="$(user_path "$1")"
  [[ -f "$in_file" ]] || die "backup file not found: $1"
  decrypt "$in_file" | tar -tzf - | grep -v '/$'
}

command -v openssl >/dev/null || die "openssl is required"
[[ $# -ge 1 ]] || usage
sub="$1"
shift
case "$sub" in
  backup) cmd_backup "$@" ;;
  restore) cmd_restore "$@" ;;
  list) cmd_list "$@" ;;
  *) usage ;;
esac
