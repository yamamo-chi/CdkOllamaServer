import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3_assets from 'aws-cdk-lib/aws-s3-assets';
import * as path from 'path'

// アプリスタック用引数
export interface OllamaStackProps extends cdk.StackProps {
  readonly eip: ec2.CfnEIP;
  readonly vpc: ec2.Vpc;
  readonly ec2Sg: ec2.SecurityGroup;
}

export class CdkOllamaStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: OllamaStackProps) {
    super(scope, id, props);

    // ==============================
    // 定数 
    // ==============================

    // EC2の性能
    const INSTANCE_TYPE = ec2.InstanceType.of(
      ec2.InstanceClass.G6, 
      ec2.InstanceSize.XLARGE
    );
    const MACHINE_IMAGE = ec2.MachineImage.latestAmazonLinux2023({
      // cpuType: ec2.AmazonLinuxCpuType.ARM_64
    });


    // ==============================
    // 処理開始
    // ==============================
    
    // EC2インスタンス用のIAMロール作成
    const ec2Role = new iam.Role(this, 'Ec2Role', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
    });

    // 配備リソースをS3経由でEC2に取得させる
    const ollamaAsset = new s3_assets.Asset(this, 'OllamaAsset', {
      path: path.join(__dirname, 'resources'),
    });

    // S3アセットへの読み取り権限をEC2に付与
    ollamaAsset.grantRead(ec2Role);

    const userData = ec2.UserData.forLinux({
      shebang: "#!/bin/bash"
    });
    userData.addCommands('dnf update -y');
    userData.addCommands('timedatectl set-timezone Asia/Tokyo');

    // S3にアップロードした配備リソースを取得
    const ollamaZip = userData.addS3DownloadCommand({
      bucket: ollamaAsset.bucket,
      bucketKey: ollamaAsset.s3ObjectKey,
    });
    userData.addCommands(
      `unzip ${ollamaZip} -d /home/ec2-user/ollama/`,
      `rm ${ollamaZip}`,
    );

    // セットアップ
    userData.addExecuteFileCommand({
      filePath: '/home/ec2-user/ollama/setup.sh',
    });

    // サーバー起動 & モデルダウンロード
    userData.addCommands(
      'cd /home/ec2-user/ollama',
      'docker compose up -d',
      `docker compose exec -it ollama ollama pull ${this.node.tryGetContext('llmModel')}`,
    );

    // IPアドレス証明書発行
    userData.addExecuteFileCommand({
      filePath: '/home/ec2-user/ollama/issue-cert.sh',
    });

    // EC2インスタンス作成
    const instance = new ec2.Instance(this, `OllamaInstance`, {
      instanceName: 'Ollama-Instance',
      vpc: props.vpc,
      instanceType: INSTANCE_TYPE,
      machineImage: MACHINE_IMAGE,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC,
      },
      securityGroup: props.ec2Sg,
      role: ec2Role,
      userData: userData,
      ssmSessionPermissions: true,
      blockDevices: [
        {
          deviceName: '/dev/xvda',
          volume: ec2.BlockDeviceVolume.ebs(20)
        }
      ],
    });

    // EIPとEC2の紐付け
    new ec2.CfnEIPAssociation(this, 'EIPAssociation', {
      instanceId: instance.instanceId,
      allocationId: props.eip.attrAllocationId,
    });

    // --- コンソール表示 ---

    new cdk.CfnOutput(this, 'UrlOutput', {
      value: `ServerURL: https://${instance.instancePublicIp}:11434`,
    });
  }
}