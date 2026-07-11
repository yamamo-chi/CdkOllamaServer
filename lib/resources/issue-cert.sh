#!/bin/bash
set -e

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
NGINX_SSL_DIR="${SCRIPT_DIR}/nginx/ssl"

# 権限修正
chown -R ec2-user:ec2-user $SCRIPT_DIR

dnf install -y cronie

# acme.sh用にcronを起動
systemctl start crond
systemctl enable crond

# acme.shインストール
curl https://get.acme.sh | HOME=/root sh
ACME_DIR=/root/.acme.sh

# パブリックIP取得
PUBLIC_IP=$(curl -s http://checkip.amazonaws.com)

# IPアドレス証明書発行
$ACME_DIR/acme.sh --issue \
  --standalone \
  --httpport 80 \
  --listen-v4 \
  -d $PUBLIC_IP \
  --server letsencrypt \
  --cert-profile shortlived \
  --days 3

# NginxへIPアドレス証明書のインストールと自動更新設定
mkdir -p $NGINX_SSL_DIR
$ACME_DIR/acme.sh --install-cert -d $PUBLIC_IP \
  --key-file ${NGINX_SSL_DIR}/key.pem \
  --fullchain-file ${NGINX_SSL_DIR}/fullchain.pem \
  --reloadcmd "chown ec2-user:ec2-user ${NGINX_SSL_DIR}/*.pem && docker exec ollama-proxy nginx -s reload"