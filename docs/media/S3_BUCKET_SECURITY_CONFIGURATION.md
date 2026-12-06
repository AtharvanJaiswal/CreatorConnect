# CreatorConnect — Amazon S3 Bucket Security & Console Configuration (`ap-south-1`)

**Provisioning Status:** **PROPOSED CONFIGURATION FOR OWNER REVIEW — DO NOT CREATE YET**  
**Target Region:** `ap-south-1` (Mumbai)

---

## 1. Environment-Specific Bucket Naming Proposal

S3 bucket names are globally unique across all AWS accounts; treat the names below as suggestions appending your AWS account ID or random suffix so availability is guaranteed:

| Environment           | Suggested Bucket Name (`S3_BUCKET`)             | AWS Account Boundary              | Notes                                                                 |
| :-------------------- | :---------------------------------------------- | :-------------------------------- | :-------------------------------------------------------------------- |
| **Development (AWS)** | `creatorconnect-dev-media-<aws-account-id>`     | Sandbox / Dev Account             | Used only if cloud dev S3 testing is desired alongside local emulator |
| **Staging**           | `creatorconnect-staging-media-<aws-account-id>` | CreatorConnect Staging Account    | Synthetic/QA test images only; zero live PII                          |
| **Production**        | `creatorconnect-prod-media-<aws-account-id>`    | CreatorConnect Production Account | Strict KMS CMK, CloudTrail data events, versioning & CRR ready        |

---

## 2. Exact Baseline Security Controls (Per Bucket)

Apply every control below in AWS S3 Console (**or Terraform `aws_s3_bucket_*` resources**) before issuing credentials or running ECS tasks:

1. **Block All Public Access (`BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets`):** **`ALL 4 ON`**.
2. **Object Ownership & ACLs:** Select **Bucket owner enforced (ACLs disabled)** — disables all legacy S3 ACL grants (`public-read`, etc.).
3. **Default Server-Side Encryption:**
   - Staging: **SSE-S3 (`AES256`)** or **SSE-KMS (`alias/cc-staging-s3`)** with **Bucket Key Enabled** (cuts KMS API request fees ~99%).
   - Production: **SSE-KMS (`alias/cc-prod-s3` Customer Managed Key)** with **Bucket Key Enabled** and annual CMK key rotation ON.
4. **Bucket Versioning:** **Enabled** on Production (protects against accidental deletes; supports versioned purge on account erasure) and optionally enabled in Staging (`30d` noncurrent version expiry).
5. **TLS-Only & Deny Public Grants Bucket Policy (JSON):**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureHTTPTransport",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>",
        "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/*"
      ],
      "Condition": {
        "Bool": {
          "aws:SecureTransport": "false"
        }
      }
    },
    {
      "Sid": "DenyUnencryptedPutObjectUnlessBucketDefaultHandlesIt",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::creatorconnect-<env>-media-<account-id>/*",
      "Condition": {
        "Null": {
          "s3:x-amz-server-side-encryption": "false"
        },
        "StringNotEquals": {
          "s3:x-amz-server-side-encryption": ["AES256", "aws:kms"]
        }
      }
    }
  ]
}
```

---

## 3. Exact S3 CORS Configuration (Browser Direct Presigned `PUT` / Image Read)

Note: Adjust `AllowedOrigins` strictly to your environment frontend domain (never `*` in Staging/Production):

```json
[
  {
    "AllowedHeaders": ["Content-Type", "Content-Length", "x-amz-checksum-sha256"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedOrigins": ["https://admin.staging.creatorconnect.in"],
    "ExposeHeaders": ["ETag", "x-amz-checksum-sha256"],
    "MaxAgeSeconds": 300
  }
]
```

_(For Production, replace `AllowedOrigins` with `["https://admin.creatorconnect.in"]` and any future authorized web origins; native Android/iOS Flutter clients do not send browser CORS headers.)_

---

## 4. Recommended S3 Lifecycle Rules (Review Before Activation)

| Rule ID                      | Prefix Scope         | Action                                                                                     | Justification                                                                 |
| :--------------------------- | :------------------- | :----------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `abort-incomplete-multipart` | Entire Bucket (`""`) | Abort incomplete multipart uploads after `1 day`                                           | Prevents orphaned multipart parts charging storage                            |
| `expire-stale-quarantine`    | `quarantine/`        | Expire current objects after `7 days`                                                      | Safety backstop behind Worker `CleanupScheduler` if confirmation never occurs |
| `expire-noncurrent-versions` | Entire Bucket (`""`) | Permanently delete noncurrent object versions after `30 days` (Staging) / `90 days` (Prod) | Controls version bloat while preserving short recovery window                 |

---

## 5. CloudTrail Data Events & Cost Disclosure

- **Management Events (`s3:PutBucketPolicy`, `CreateBucket`, `DeleteBucket`):** Free for the first CloudTrail trail copy in AWS.
- **S3 Object Data Events (`PutObject`, `GetObject`, `DeleteObject`):** Opt-in inside CloudTrail **Advanced Event Selectors** targeting specifically `creatorconnect-prod-media-<account-id>/profiles/` and `portfolios/` (or entire bucket).
- **Cost Impact:** **`$0.10 USD` per `100,000` data events** (`~₹8.50 INR` per 100k object API calls at ₹85/$) + minimal S3 log storage. Recommended **enabled in Production** for forensic auditability of `GetObject`/`PutObject`/`DeleteObject`, and **omitted or sampled in minimal Staging** to avoid unnecessary cost.
