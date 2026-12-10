# Signing the Windows Installer with Azure Artifact Signing (#311)

The release pipeline signs the Windows installer and the `Sketchdraw.exe` it contains with [Azure Artifact Signing](https://learn.microsoft.com/azure/artifact-signing/) (Public Trust), as soon as the repository variables named below are set. If they are missing, the installer stays unsigned, and the release notes state this. If only some of the four `AZURE_SIGNING_*` variables are set, the packaging run aborts instead of publishing unsigned.

Costs: Basic tier 9.99 USD per month for up to 5,000 signatures. There is no key to download, and no secret is stored in GitHub: the pipeline signs in via OIDC.

## Prerequisites

- An Azure account with its own Entra tenant and a subscription (not an employer's corporate tenant).
- Public Trust is only possible for **organizations** in the EU, not for individuals. Required are the company name, website, an email address on the company domain, business address and a business identifier. The names in the certificate (CN, O) correspond to the legally validated name, not to "Sketchdraw".
- Validation takes 1 to 30 business days and allows three attempts. Later changes require a new validation.

## 1. Set up Azure (possible only in the portal)

1. **Register the resource provider:** Subscriptions → your subscription → Resource providers → `Microsoft.CodeSigning` → Register.
2. **Create the Artifact Signing account:** Search for "Artifact Signing Accounts" → Create. Region of your choice (North Europe and West Europe are possible), tier Basic. The name is 3 to 24 characters long, globally unique and must not begin with "one". The account overview shows the endpoint as "Account URI" (North Europe: `https://neu.codesigning.azure.net`, West Europe: `https://weu.codesigning.azure.net`). It must match the region of the account, otherwise "403 Forbidden" follows.
3. **Identity validation:** Account → Identity validations → New Identity → Organization → Public. You need the role "Artifact Signing Identity Verifier" on the account. The names must match exactly the ID of the company representative. The primary email address must be a monitored mailbox on the company domain; the confirmation link expires after seven days.
4. **Certificate profile:** After "Completed": Account → Certificate profiles → Create → type "Public Trust" → assign names → under "Verified CN and O" choose the identity. The preview ("Certificate Subject Preview") shows the **CN**, which you need as the publisher name.

## 2. Connect GitHub with Azure (OIDC)

This can be done in the portal (Entra ID → App registrations) or with the Azure CLI. The commands assume that you are signed in with `az login` in the correct tenant.

```bash
APP_ID=$(az ad app create --display-name sketchdraw-release --query appId -o tsv)
az ad sp create --id "$APP_ID"

# One entry is sufficient, because the packaging job uses the environment "release".
az ad app federated-credential create --id "$APP_ID" --parameters '{
  "name": "github-release",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:J-ARTS/de.sketchdraw.io:environment:release",
  "audiences": ["api://AzureADTokenExchange"]
}'

# Role "Signer" only on the signing account, not on the entire subscription.
ACCOUNT_ID=$(az resource show --ids "/subscriptions/<subscription-id>/resourceGroups/<gruppe>/providers/Microsoft.CodeSigning/codeSigningAccounts/<konto>" --query id -o tsv)
az role assignment create --assignee "$APP_ID" \
  --role "Artifact Signing Certificate Profile Signer" --scope "$ACCOUNT_ID"
```

If the role name or the resource type does not match in your tenant, use the portal instead: signing account → Access control (IAM) → Add role assignment → "Artifact Signing Certificate Profile Signer" → the app `sketchdraw-release`.

## 3. Set repository variables

Settings → Secrets and variables → Actions → **Variables** (not secrets, the values are not confidential):

| Variable | Value |
| --- | --- |
| `AZURE_CLIENT_ID` | Application (client) ID of the app `sketchdraw-release` |
| `AZURE_TENANT_ID` | Directory (tenant) ID |
| `AZURE_SUBSCRIPTION_ID` | ID of the subscription |
| `AZURE_SIGNING_ENDPOINT` | Account URI from the account overview, e.g. `https://neu.codesigning.azure.net` |
| `AZURE_SIGNING_ACCOUNT` | Name of the Artifact Signing account |
| `AZURE_SIGNING_PROFILE` | Name of the certificate profile |
| `AZURE_SIGNING_PUBLISHER` | CN from the Certificate Subject Preview |

The `AZURE_SIGNING_*` variables switch signing on. Set them only once the account, profile and role are complete.

## 4. Verify

After a release run, check the installer under Windows:

```powershell
Get-AuthenticodeSignature .\Sketchdraw-<version>-windows-x64.exe | Format-List Status, SignerCertificate, TimeStamperCertificate
```

`Status` must be `Valid`, and the publisher must match the validated company name. The pipeline's installer smoke test does not confirm the signature, and a valid signature does not mean that SmartScreen stops warning immediately: reputation builds up through downloads.

## Technology and known limits

- `scripts/release.mjs` (`resolveSigningConfiguration`) passes the four values as `-c.win.azureSignOptions.*` to electron-builder. The builder installs the PowerShell module `TrustedSigning` and calls `Invoke-TrustedSigning` for the app EXE and the installer, before the SHA-256 checksum is computed for the manifest and the update check.
- Sign-in runs via `azure/login` (Azure CLI) and the credential chain of the module. This path is untested until the first real run. If it fails, the fallback is a service principal with a secret (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` as environment variables of the packaging step).
- The timestamps come from `http://timestamp.acs.microsoft.com`. As a result the signature remains valid even after the short-lived certificate has expired.
- Releases that have already been published remain unsigned.
