# B8 – independent final re-check

Codex, 2026-11-16 12:25:20 UTC, final service SHA-256 `91b4310efad6c074dcc9cd29565395005eb5fe169f20ae60b356ff360a59a2c4`. After-hashes checked 12:26:30 UTC.

**Result: PASS for the isolated service regression case.** The historical reproduction under `b8-independent-before/` remains unchanged and proves the previous error.

The original own probe was bundled again in a separate `/tmp` directory from the real current product sources. Only the expectations were changed to the healthy state: after a successful two-image publication, upload 1 of the follow-up publication is confirmed and upload 2 is synthetically rejected with HTTP 403 before application. There are no concurrent settings writes; remote GETs return no digest.

Actual finding:
- File **and** memory contain after the partial failure `published` v2/v1 and `pending` exclusively for image 2.
- The first service instance was terminated, the next one started from the same file.
- Afterwards exactly one upload, exclusively image 2; result `synced`, both images v2, `pending` empty. Image 1 is neither wrongly questioned nor uploaded twice.
- `findingReproduced: false`, `productRegressionPass: true`, process exit 0.

Actually executed:

```text
node /tmp/sketchdraw-210-b8-final-probe/build.mjs
node /tmp/sketchdraw-210-b8-final-probe/probe.mjs
```

The product diff against the previous snapshot `87caa6ee…` affects exclusively `updateLiveLinks` and its comment. It stores the return value of `parseConfluenceLinks` instead of the entered references. The parser rebuilds link, maps and entries. The empty return value removes the link field; callback errors remain unaltered outside the parser catch. Historical ownership proofs and pending intents are not discarded across the board. No further material finding in the narrow diff.

The new Fable tests in `tests/unit/confluence-live-service.spec.ts:927` were read independently. They cover this partial failure in the same and a newly loaded instance. The second test lets upload 2 actually arrive and only the response disappear: without a digest, then exclusively image 2 remains blocked and no further upload version arises. This protection was not executed again in this own probe; it is the subject of the read Fable regression and its check evidence.

All 22 actually bundled product sources and the test file read as fixture template were hash-identical after bundle creation and after the probe. Full manifest attached; exact product snapshots and bundle remain exclusively under `/tmp/sketchdraw-210-b8-final-probe/`.

- Harness: `edfba1db49049584e88aeb83ec0966605fccffadfd4a19741ac7971e41f4bb33`
- Bundle: `70a804be73ae393a8cdbe4953c47e3af38cdbae0984a69a73c5916a9830417c6`
- Result: `104a9b38b4c46e06287d384d700a610e92899654049e5da5339c406572eb0c17`

No product/repository test files changed, no app or tenant used, no native tests or repository builds run. This is a synthetic service/file-system check, **not a native, tenant or target-branch integration acceptance**. Root carries out the further checks separately.
