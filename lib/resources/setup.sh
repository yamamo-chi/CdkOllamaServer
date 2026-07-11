#!/bin/bash
set -e

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)

# 権限修正
chown -R ec2-user:ec2-user $SCRIPT_DIR

########################
# Dockerインストール
########################

dnf install -y docker

# docker実行権限付与
usermod -aG docker ec2-user

# Docker Composeインストール
mkdir -p /usr/libexec/docker/cli-plugins
curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-$(uname -m) -o /usr/libexec/docker/cli-plugins/docker-compose
chmod +x /usr/libexec/docker/cli-plugins/docker-compose


########################
# NVIDIAドライバーインストール
########################

# NVIDIA リポジトリの有効化
dnf install nvidia-release -y

# NVIDIA ドライバーのインストール
dnf install kernel-devel-$(uname -r) kernel-headers-$(uname -r) -y
dnf install nvidia-driver-cuda -y

# OSを再起動しない代わりに、NVIDIAカーネルモジュールを強制的にロードする
modprobe nvidia || true
modprobe nvidia-uvm || true

# NVIDIA Container Toolkitのインストール
dnf install nvidia-container-toolkit -y

# DockerにNVIDIAランタイムを認識させる
nvidia-ctk runtime configure --runtime=docker

# docker起動
systemctl daemon-reload
systemctl enable docker
systemctl start docker
