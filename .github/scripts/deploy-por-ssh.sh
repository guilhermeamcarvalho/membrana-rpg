#!/usr/bin/env bash
# Roda o membrana-deploy no servidor por SSH. Usado pelo .github/workflows/deploy.yml.
#
# Algumas conexões do GitHub até a porta 22 do servidor dão timeout sem chegar nele. Por isso:
# - mostra o IP de saída deste runner, para levar à Hostinger se o bloqueio continuar;
# - tenta a conexão até 3 vezes, com 1 minuto entre elas;
# - se nenhuma conectar, grava sem_conexao=true na saída do passo, e o workflow tenta de novo
#   em outro runner (outro IP). Se o membrana-deploy rodar e falhar, não tenta de novo.
set -euo pipefail

: "${CHAVE:?falta a chave}" "${HOSTS_CONHECIDOS:?faltam os hosts conhecidos}"
: "${SERVIDOR:?falta o servidor}" "${USUARIO:?falta o usuário}" "${COMMIT:?falta o commit}"

TENTATIVAS=3
ESPERA=${ESPERA:-60}

ip=$(curl -fsS --max-time 10 https://api.ipify.org || echo desconhecido)
echo "IP de saída deste runner: $ip"

install -m 700 -d ~/.ssh
printf '%s\n' "$CHAVE" > ~/.ssh/deploy
chmod 600 ~/.ssh/deploy
printf '%s\n' "$HOSTS_CONHECIDOS" > ~/.ssh/known_hosts

# O commit é só hexadecimal; mesmo assim, confere antes de mandar ao servidor.
[[ $COMMIT =~ ^[0-9a-f]{40}$ ]] || { echo "commit inválido: $COMMIT"; exit 1; }

for ((tentativa = 1; tentativa <= TENTATIVAS; tentativa++)); do
  status=0
  ssh -i ~/.ssh/deploy -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=30 \
    "$USUARIO@$SERVIDOR" "sudo /usr/local/sbin/membrana-deploy $COMMIT" || status=$?
  if ((status == 0)); then
    exit 0
  fi
  # O ssh sai com 255 quando não conecta; outra saída é do próprio membrana-deploy.
  if ((status != 255)); then
    echo "::error::O membrana-deploy falhou no servidor (saída $status)."
    exit "$status"
  fi
  echo "::warning::Tentativa $tentativa de $TENTATIVAS: sem conexão SSH com $SERVIDOR a partir do IP $ip."
  if ((tentativa < TENTATIVAS)); then
    sleep "$ESPERA"
  fi
done

echo "::warning::Sem conexão SSH depois de $TENTATIVAS tentativas a partir do IP $ip. Informe esse IP à Hostinger se acontecer de novo."
echo "sem_conexao=true" >> "${GITHUB_OUTPUT:-/dev/null}"
exit 255
