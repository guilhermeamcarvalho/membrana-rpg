# Servidor

Como montar, publicar, fazer backup e acompanhar a MEMBRANA em produção. Os arquivos ficam em [`deploy/`](../deploy/); este guia diz quando usar cada um.

## Decisão

Decidido em 19/11/2026 (ver "Hospedagem, deploy e backup" na [arquitetura](arquitetura-tecnica.md)): **um VPS pequeno com Ubuntu LTS**, com o app como serviço do systemd atrás do Caddy. Fica sempre no ar, custa de zero a poucos dólares por mês e é tudo nosso. Fly.io e o PC com Cloudflare Tunnel ficaram de fora: o primeiro pede volume pago para o SQLite, e o segundo só funciona com o PC ligado.

Qualquer VPS com 1 vCPU e 1 a 2 GB de RAM serve (Hetzner CX22, Oracle Cloud Free Tier, Contabo e similares). Os scripts foram testados no **Ubuntu 24.04 LTS** e devem funcionar no 26.04 LTS e no Debian estável.

## Como fica o servidor

```text
Internet ──443──▶ Caddy (HTTPS automático) ──▶ 127.0.0.1:3000 Node (membrana.service)
                                                   │
/srv/membrana/                                       ▼
  repo.git/              espelho do GitHub        SQLite + uploads
  releases/<commit>/     uma pasta por versão (as 5 mais novas)
  current ──▶ releases/<commit>   a versão no ar
  data/membrana.db         o banco (fora das versões: sobrevive aos deploys)
  data/uploads/          mapas, tokens, fotos, músicas
  backups/               cópia do banco antes de cada deploy (as 10 mais novas)
/etc/membrana.env          configuração e segredos (root:membrana, 640)
/usr/local/sbin/membrana-deploy   o comando de deploy
```

- **`membrana.service`:** roda `node src/index.ts` como o usuário `membrana`, sem shell e sem sudo, e reinicia sozinho se o processo cair. Só consegue escrever em `/srv/membrana/data`.
- **`membrana-backup.timer`:** roda o backup às 4h todo dia.
- **Caddy:** pede e renova o certificado do Let's Encrypt sozinho e repassa WebSocket (a mesa) sem configuração extra.

## 1. Antes de começar

1. **Chave SSH no seu PC**, se ainda não tiver (PowerShell):

   ```powershell
   ssh-keygen -t ed25519 -C "membrana"
   Get-Content $HOME\.ssh\id_ed25519.pub   # cole isto no painel do VPS ao criar o servidor
   ```

2. **Crie o VPS** com Ubuntu 24.04 LTS (ou mais novo) e a sua chave pública. Anote o IP.
3. **Aponte o domínio:** no painel do seu domínio, crie um registro **A** com o nome escolhido (como `membrana` ou `@`) apontando para o IP. Se o VPS tiver IPv6, crie também um **AAAA**. Confira no PowerShell; deve aparecer o IP do VPS:

   ```powershell
   Resolve-DnsName membrana.seudominio.com
   ```

   O Caddy só consegue o certificado depois que o domínio aponta para o servidor.

## 2. Preparar o servidor (#25)

Entre como root (é como o VPS vem) e rode o script de preparação:

```bash
ssh root@<ip-do-servidor>
apt-get update && apt-get install -y git
git clone https://github.com/guilhermeamcarvalho/limiar-rpg.git /root/membrana
cd /root/membrana
bash deploy/preparar-servidor.sh --admin guilherme --dominio membrana.seudominio.com --email voce@exemplo.com
```

O script pede uma senha para o usuário `guilherme`. Ela serve só para o `sudo`; o SSH continua aceitando **apenas a chave**. Ele faz, nesta ordem:

1. atualiza o sistema e instala git, sqlite3, rclone, ufw e o resto;
2. cria o administrador com sudo e copia para ele a chave do root. Depois liga o SSH só por chave e sem root (`PermitRootLogin no`). Se o administrador não tiver chave, o script **para antes** de desligar a senha, para você não ficar trancado do lado de fora;
3. liga o firewall (22, 80 e 443) e as atualizações de segurança automáticas, com reinício às 5h quando uma atualização pedir;
4. instala o Node da versão do `.nvmrc` (NodeSource) e o pnpm da versão do `package.json`;
5. instala o Caddy com o seu domínio, o usuário `membrana`, as pastas, o `/etc/membrana.env` (já com um `SESSION_SECRET` novo) e os serviços do systemd.

Pode rodar de novo quando quiser: ele não estraga o que já está feito e não mexe no `/etc/membrana.env` existente.

**Antes de fechar a sessão do root**, abra outro terminal no PC e confirme que você entra como administrador:

```powershell
ssh guilherme@<ip-do-servidor>
sudo -v    # pede a senha que você acabou de definir
```

### Conferir (critérios de aceite da #25)

```bash
# Login por senha é recusado: a resposta deve ser "Permission denied (publickey)".
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password guilherme@<ip>
sudo ufw status          # só 22/tcp, 80/tcp e 443/tcp (e as mesmas em v6)
node -v                  # v26.x, a versão do .nvmrc
```

## 3. Configurar e publicar (#26 e #27)

1. **Configuração:** `sudo nano /etc/membrana.env`. O que cada variável faz está no próprio arquivo ([modelo](../deploy/membrana.env.example)). Para o login com Discord, cadastre no portal do Discord a URL de retorno `https://membrana.seudominio.com/api/auth/discord/callback`.
2. **Primeiro deploy:**

   ```bash
   sudo membrana-deploy
   ```

   Ele termina com `Publicado: 0.0.0+<commit>` e o `/health` respondendo com essa versão.

3. **Conferir:** abra `https://membrana.seudominio.com/health`. Deve responder `{"ok":true,"versao":"0.0.0+<commit>"}`, com o cadeado do navegador sem aviso.

### Conferir (critérios de aceite da #26)

```bash
curl https://membrana.seudominio.com/health                         # certificado válido, sem -k
sudo kill -9 $(systemctl show -p MainPID --value membrana)          # mata o app
sleep 5; systemctl is-active membrana; curl -s localhost:3000/health # voltou em segundos
sudo journalctl -u membrana -n 20 --no-pager                              # os logs do app
```

## 4. Deploy do dia a dia (#27)

```bash
sudo membrana-deploy             # publica o último commit da main
sudo membrana-deploy a1b2c3d     # publica um commit, branch ou tag específico
sudo FORCAR=1 membrana-deploy    # refaz a versão que já está no ar
```

O script monta a versão nova numa pasta própria, instala, faz o build, copia o banco e roda as migrações. **Só então** troca o `current` e reinicia. Se qualquer passo antes da troca falhar (inclusive uma migração com erro), ele para e o serviço continua na versão anterior. A migração roda numa transação, então nada fica pela metade. Se depois do reinício o `/health` não responder com a versão nova em 40 s, ele volta sozinho para a versão anterior.

**Voltar para uma versão antiga à mão:** `sudo membrana-deploy <commit-antigo>`. Se a versão nova tinha migração, o banco já está migrado; em geral as migrações só acrescentam colunas e a versão antiga funciona. Se não funcionar, restaure a cópia de antes do deploy:

```bash
ls -t /srv/membrana/backups/            # antes-do-deploy-<data>-<commit>.db
sudo systemctl stop membrana
sudo -u membrana cp /srv/membrana/backups/antes-do-deploy-....db /srv/membrana/data/membrana.db
sudo rm -f /srv/membrana/data/membrana.db-wal /srv/membrana/data/membrana.db-shm
sudo systemctl start membrana
```

Quando o próprio `deploy/deploy.sh` mudar, o deploy avisa no fim e mostra o comando para atualizar o instalado.

### Deploy automático (opcional)

O workflow [`deploy.yml`](../.github/workflows/deploy.yml) publica sozinho quando o CI passa num push na `main`. Ele vem desligado. Para ligar:

1. No servidor, crie um usuário só para o deploy, que só pode rodar o `membrana-deploy`:

   ```bash
   sudo adduser --disabled-password --gecos '' deploy
   echo 'deploy ALL=(root) NOPASSWD: /usr/local/sbin/membrana-deploy' | sudo tee /etc/sudoers.d/membrana-deploy
   sudo chmod 440 /etc/sudoers.d/membrana-deploy && sudo visudo -c
   ```

2. No PC, gere uma chave só para isso: `ssh-keygen -t ed25519 -f membrana-deploy -N '""'`. No servidor, coloque a pública em `/home/deploy/.ssh/authorized_keys` com `restrict ` no começo da linha (sem terminal e sem redirecionamentos).
3. No GitHub, em *Settings → Environments*, crie o ambiente `producao` com:
   - os segredos `DEPLOY_SSH_KEY` (a chave privada) e `DEPLOY_KNOWN_HOSTS` (a saída de `ssh-keyscan membrana.seudominio.com`);
   - as variáveis `DEPLOY_HOST` (o domínio) e `DEPLOY_USUARIO` (`deploy`).
4. Em *Settings → Variables*, crie `DEPLOY_AUTOMATICO` com o valor `true`.

Algumas conexões do GitHub até a porta 22 do servidor dão timeout sem chegar nele. Por isso o [`deploy-por-ssh.sh`](../.github/scripts/deploy-por-ssh.sh) tenta conectar até 3 vezes, com 1 minuto entre elas. Se nenhuma conectar, o job `nova-tentativa` repete tudo em outro runner, que tem outro IP. Se o `membrana-deploy` chegar a rodar e falhar, não há nova tentativa. O log mostra o IP de saída de cada runner; se o bloqueio continuar, leve esses IPs à Hostinger.

## 5. Backup (#28)

Todo dia às 4h, o [`backup.sh`](../deploy/backup.sh) faz uma cópia consistente do banco (mesmo com o app gravando) e confere a integridade dela. Depois manda a cópia compactada e os uploads para o Google Drive pelo rclone e apaga as cópias com mais de 14 dias:

```text
gdrive:membrana-backup/
  banco/membrana-AAAA-MM-DD.db.gz      uma por dia, as 14 mais novas
  uploads/atual/                     espelho de data/uploads
  uploads/anteriores/AAAA-MM-DD/     o que foi apagado ou trocado naquele dia (14 dias)
```

### Ligar o rclone ao Google Drive (uma vez)

O servidor não tem navegador, então a autorização é feita no seu PC:

1. No PC: `winget install Rclone.Rclone`, reabra o terminal e rode `rclone authorize "drive" "eyJzY29wZSI6ImRyaXZlLmZpbGUifQ"`. O segundo argumento pede só o acesso **drive.file**, que deixa o rclone ver apenas os arquivos que ele mesmo criou. Entre na conta do Google no navegador que abrir e copie o token que aparece no terminal.
2. No servidor: `sudo -u membrana -H rclone config`, e responda:
   - `n` (novo remoto), nome **`gdrive`**, tipo **`drive`**;
   - deixe *client_id* e *client_secret* em branco, *scope* **`drive.file`**, *service_account_file* em branco;
   - *Edit advanced config?* `n`; *Use web browser to automatically authenticate?* **`n`**, e cole o token do passo 1;
   - *Configure this as a Shared Drive?* `n`; confirme com `y` e saia com `q`.
3. Teste agora, sem esperar a madrugada:

   ```bash
   sudo systemctl start membrana-backup
   sudo journalctl -u membrana-backup -n 20 --no-pager     # termina com "Backup de <data> concluído."
   systemctl list-timers membrana-backup               # a próxima execução, às 4h
   ```

   A pasta `membrana-backup` aparece no seu Google Drive.

**Saber se o backup parou (opcional):** crie um monitor de cron no Sentry (*Crons → Add Monitor*, todo dia às 4h, tolerância de 60 min) e coloque a URL de check-in em `BACKUP_CHECKIN_URL` no `/etc/membrana.env`. O backup avisa quando começa, quando termina e quando falha; se uma noite passar sem aviso, o Sentry manda e-mail.

### Testar a restauração (todo mês)

Backup que nunca foi restaurado não é backup. No dia 1 de cada mês, o workflow [`lembrete-restauracao.yml`](../.github/workflows/lembrete-restauracao.yml) abre uma issue com este roteiro:

1. No PC, configure o rclone uma vez com o **mesmo nome de remoto** (`rclone config`: `n`, `gdrive`, `drive`, scope `drive.file`; aqui o navegador abre sozinho).
2. Na raiz do repositório, pelo **Git Bash**:

   ```bash
   deploy/restaurar.sh --listar        # as cópias que existem
   deploy/restaurar.sh                 # baixa a mais nova (ou: deploy/restaurar.sh 2026-11-19)
   ```

   Vai tudo para `data/restaurado/`, sem tocar no `data/` do dia a dia. O script confere a integridade do banco e mostra como abrir o app com ele.

3. Abra o app com o banco restaurado (no PowerShell, os comandos que o script mostrou), entre com a sua conta e confira se os casos de ontem estão lá.
4. Apague `data/restaurado/` e feche a issue.

**Restaurar em produção** (perda de dados de verdade):

```bash
# Baixa como o usuário membrana, que tem o rclone configurado (troque a data se precisar).
sudo -u membrana -H env MEMBRANA_RESTAURAR_EM=/srv/membrana/restaurado \
  bash /srv/membrana/current/deploy/restaurar.sh 2026-11-19
sudo systemctl stop membrana
sudo -u membrana cp /srv/membrana/restaurado/membrana.db /srv/membrana/data/membrana.db
sudo rm -f /srv/membrana/data/membrana.db-wal /srv/membrana/data/membrana.db-shm
sudo -u membrana cp -r /srv/membrana/restaurado/uploads/. /srv/membrana/data/uploads/
sudo FORCAR=1 membrana-deploy       # roda as migrações no banco restaurado e sobe o app
sudo rm -rf /srv/membrana/restaurado
```

## 6. Erros e queda (#29)

### Sentry

1. Crie uma conta gratuita em sentry.io e **dois projetos**: um *Node.js* (`membrana-server`) e um *React* (`membrana-client`).
2. No `/etc/membrana.env`, preencha `SENTRY_DSN` com o DSN do projeto Node e `SENTRY_DSN_CLIENT` com o do React. O do client entra no build, então rode `sudo FORCAR=1 membrana-deploy` depois de mudar.
3. Teste com um erro forçado. No servidor:

   ```bash
   sudo -u membrana -H bash -c 'set -a; . /etc/membrana.env; . /srv/membrana/current/VERSAO.env; cd /srv/membrana/current/server && node src/scripts/testar-sentry.ts'
   ```

   No navegador, abra `https://membrana.seudominio.com/?testar-sentry=1`. Os dois erros aparecem no Sentry com a versão (`membrana@0.0.0+<commit>`). O Sentry manda e-mail a cada erro novo por padrão.

**O que não vai para o Sentry:** nome, e-mail ou id de quem usa; cookies e cabeçalhos (só o navegador, o `User-Agent`); corpo das requisições; a query das URLs; os códigos de convite (`/c/ERMIDA-3H33` vira `/c/:codigo`); o que a pessoa digita e o console do navegador. Isso fica em `server/src/observabilidade.ts` e `client/src/observabilidade.ts`, com testes.

### Monitor de disponibilidade

1. Crie uma conta gratuita no [UptimeRobot](https://uptimerobot.com).
2. *New monitor*: tipo **HTTP(s) – Keyword**, URL `https://membrana.seudominio.com/health`, palavra-chave `"ok":true`, intervalo **5 minutos**, alerta por **e-mail**.
3. Teste: `sudo systemctl stop membrana`, espere o e-mail (em até 5 minutos) e depois `sudo systemctl start membrana`. Chega outro e-mail avisando que voltou.

## 7. E-mail de confirmação (opcional)

Com SMTP configurado, o cadastro por e-mail manda um link para confirmar o endereço, e o Perfil oferece mandar de novo. Com o e-mail confirmado, o Discord com o mesmo e-mail pode se ligar sozinho à conta. Sem SMTP, nada sai, e quem tem conta com senha liga o Discord pelo Perfil.

1. Escolha um serviço com SMTP (Brevo, Resend, Gmail com senha de app etc.) e anote o endereço, o usuário e a senha.
2. No `/etc/membrana.env`, preencha as duas juntas:

   ```bash
   SMTP_URL=smtps://usuario:senha@smtp.exemplo.com:465
   EMAIL_REMETENTE=MEMBRANA <nao-responda@membrana.seudominio.com>
   ```

   Usuário ou senha com `@`, `:` ou `/` vão codificados (`%40`, `%3A`, `%2F`).
3. `sudo systemctl restart membrana` e crie uma conta de teste: o link chega em instantes. Se não chegar, `journalctl -u membrana` mostra o erro do SMTP. O cadastro funciona mesmo com o SMTP fora do ar.

## 8. Administrador e página /admin

A página `/admin` mostra os usuários, os casos e o estado do servidor. Nela, o administrador gera uma senha provisória, desconecta alguém de todos os aparelhos e bloqueia ou desbloqueia uma conta. Apagar contas ou casos continua fora dela.

Ninguém vira administrador pelo app: a conta precisa existir e ser marcada aqui no servidor, uma vez.

```bash
BANCO=$(sudo grep -E '^DATABASE_PATH=' /etc/membrana.env | cut -d= -f2-)
sudo -u membrana env DATABASE_PATH="$BANCO" node /srv/membrana/current/server/src/scripts/tornar-admin.ts voce@exemplo.com
# Para tirar: o mesmo comando com --tirar no fim.
```

No próximo carregamento da página, o item **Administração** aparece no menu (no celular, fica no Perfil). Para quem não é administrador, `/admin` responde "Página não encontrada".

O **último backup** que a página mostra vem do arquivo `ultimo-backup`, que o [`backup.sh`](../deploy/backup.sh) grava ao lado do banco quando tudo dá certo. Se a data ficar velha, veja os logs do backup.

## Servidor montado com o nome antigo (LIMIAR)

O app se chamava LIMIAR. Um servidor preparado antes da troca de nome tem o usuário `limiar`, a pasta `/srv/limiar`, o serviço `limiar` e o comando `limiar-deploy`. Para passar tudo para MEMBRANA de uma vez, depois de a troca de nome estar na `main`:

```bash
sudo git -C /root/limiar pull
sudo bash /root/limiar/deploy/migrar-para-membrana.sh
```

O [script](../deploy/migrar-para-membrana.sh):

1. para o serviço e copia o banco (para `/root/antes-de-membrana-<data>.db`);
2. renomeia o usuário, a pasta, o banco e o `/etc/limiar.env`;
3. troca os serviços, o comando de deploy e o log do Caddy;
4. renomeia a pasta do backup no Google Drive;
5. publica a `main` e roda um backup.

Os dados ficam. Quem estava logado precisa entrar de novo, porque o cookie de login mudou de nome. Se algo falhar no meio, corrija e rode de novo: o que já foi feito é pulado.

## Comandos do dia a dia

| Para | Comando |
| --- | --- |
| Ver os logs do app ao vivo | `sudo journalctl -u membrana -f` |
| Estado do app | `systemctl status membrana` |
| Reiniciar o app | `sudo systemctl restart membrana` |
| Versão no ar | `curl -s localhost:3000/health` |
| Logs do backup | `sudo journalctl -u membrana-backup -n 30 --no-pager` |
| Próximo backup | `systemctl list-timers membrana-backup` |
| Logs do Caddy | `sudo journalctl -u caddy -n 30 --no-pager` e `/var/log/caddy/membrana.log` |
| Recarregar o Caddy | `sudo systemctl reload caddy` |
| Espaço em disco | `df -h /srv` |
| Tornar alguém administrador | ver [8. Administrador e página /admin](#8-administrador-e-página-admin) |
