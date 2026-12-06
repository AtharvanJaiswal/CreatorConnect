# CreatorConnect — Least-Privilege IAM Task Role Policies for S3 Media

**Provisioning Status:** **POLICY PROPOSAL ONLY — NOT APPLIED TO AWS IAM**  
**Principle:** Zero static IAM User keys (`AKIA*`). ECS Fargate Tasks assume dedicated **Task IAM Roles** resolved automatically via AWS SDK v3 default credential chain (`S3StorageProvider`).

---

## 1. Core REST API ECS Task Role (`cc-<env>-api-task-role`)

Needs to generate short-lived presigned `PUT` URLs into `quarantine/<env>/*`, call `HeadObject`, generate short-lived presigned `GET` URLs for promoted objects, and delete user assets upon authorized `DELETE /api/v1/media/:mediaId` (plus account erasure purge):

- **NEVER grant `s3:ListBucket` on `/` without prefix restriction** (actually only `Delete`/`ListBucket` restricted strictly to `profiles/*`, `portfolios/*`, `public-assets/*`, `quarantine/*` for erasure adapter `ListObjectVersions`), and **NEVER grant `s3:*`, `*` resources, or `s3:PutBucketPolicy`**.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ApiPresignQuarantinePutAndInspect",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:HeadObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::creatorconnect-<env>-media-<account-id>/quarantine/<env>/*"]
    },
    {
      "Sid": "ApiSignReadAndDeletePromotedUserMedia",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:HeadObject",
        "s3:DeleteObject",
        "s3:DeleteObjectVersion",
        "s3:AbortMultipartUpload"
      ],
      "Resource": [
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/profiles/*",
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/portfolios/*",
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/public-assets/*"
      ]
    },
    {
      "Sid": "ApiScopedBucketListForGdprErasureOnly",
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:ListBucketVersions", "s3:ListBucketMultipartUploads"],
      "Resource": "arn:aws:s3:::creatorconnect-<env>-media-<account-id>",
      "Condition": {
        "StringLike": {
          "s3:prefix": ["users/*", "profiles/*", "portfolios/*"]
        }
      }
    },
    {
      "Sid": "KmsDataKeyForPresignedS3Objects",
      "Effect": "Allow",
      "Action": ["kms:Encrypt", "kms:Decrypt", "kms:ReEncrypt*", "kms:GenerateDataKey*"],
      "Resource": "arn:aws:kms:ap-south-1:<account-id>:key/<s3-cmk-key-id>",
      "Condition": {
        "StringEquals": {
          "kms:ViaService": "s3.ap-south-1.amazonaws.com"
        }
      }
    }
  ]
}
```

---

## 2. Background Worker ECS Task Role (`cc-<env>-worker-task-role`)

Needs to read & delete raw objects inside `quarantine/<env>/*`, write stripped images and WebP derivatives into `profiles/*`, `portfolios/*`, and legacy `public-assets/*`, and delete superseded old avatars after TX commit:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "WorkerReadAndPurgeQuarantine",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:HeadObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::creatorconnect-<env>-media-<account-id>/quarantine/*"]
    },
    {
      "Sid": "WorkerPublishAndPurgeSupersededMedia",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:HeadObject", "s3:DeleteObject"],
      "Resource": [
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/profiles/*",
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/portfolios/*",
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/public-assets/*"
      ]
    },
    {
      "Sid": "KmsForWorkerMediaCrypto",
      "Effect": "Allow",
      "Action": ["kms:Encrypt", "kms:Decrypt", "kms:GenerateDataKey*"],
      "Resource": "arn:aws:kms:ap-south-1:<account-id>:key/<s3-cmk-key-id>",
      "Condition": {
        "StringEquals": {
          "kms:ViaService": "s3.ap-south-1.amazonaws.com"
        }
      }
    }
  ]
}
```

---

## 3. Roles Explicitly Denied S3 Media Bucket Access

- **`web-shell` ECS Task Role:** **ZERO** S3 bucket permissions (browser uploads directly via short-lived `api`-issued presigned URLs).
- **`realtime` ECS Task Role:** **ZERO** S3 bucket permissions.
- **EC2 / Developer Local Machines:** Use temporary STS IAM Identity Center sessions scoped to `dev`/`staging` only—never export prod bucket keys to `.env`.
