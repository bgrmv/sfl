#!/usr/bin/env bash
# The state of the VPS after a deploy, in Markdown (S9.3): what the site cannot see from its container.
# Run by deploy-env.yml: ssh vps 'bash -s' < scripts/server-report.sh
# The summary of a run may be read by others: no logs of the app, no environment, no addresses.
set -u

block() {
  printf '\n### %s\n\n```\n' "$1"
  shift
  timeout 20 "$@" 2>&1 || echo 'not available'
  printf '```\n'
}

printf '## Server, %s\n' "$(date -u '+%Y-%m-%d %H:%M UTC')"
block 'Up and load' uptime
block 'Disk' df -h /
block 'Memory' free -h
block 'Docker on the disk' docker system df
block 'Containers' docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}'
block 'Restarts and memory kills' sh -c \
  'docker ps -aq | xargs -r docker inspect --format "{{.Name}} restarts={{.RestartCount}} oom={{.State.OOMKilled}} since={{.State.StartedAt}}"'
block 'System journal' journalctl --disk-usage
