+++
schema_version = 1
id = "01M9Y6FKGJA1ZQFTKG8ZXR5XQ3"
title = "Keep nheer.me short links stable and deploy them separately"
date = "2026-12-16"
status = "accepted"
tags = []
supersedes = []
superseded_by = []
depends_on = []
related_to = ["01M9Y4GP0DWWHV8QHTS2CN7TFG"]
+++
## Decision

Keep stable short links at nheer.me and run them independently of the catalogue. Review each alias in Git. Its first path segment names the project. Resolve the destination from the same public entry that supplies the catalogue, and return a temporary 302 redirect. Never reassign a published name to another project.

## Context

A link shared in a talk, video or README may outlive a project site. The destination can change. Keeping links in a separate deployment lets the catalogue change without interrupting those links. A visitor should reach the demo in one redirect.

## Consequences

The existing host keeps the root redirect and www handling. It forwards other paths internally to a dedicated Cloudflare Worker. This avoids changing DNS and leaves two providers in the request path. Check both the Worker and the public hostname. Reject queries on aliases because the proxy can append incoming parameters to a redirect. Keep daily redirect totals separate from catalogue clicks and page loads. A failure to count must leave the redirect usable.
