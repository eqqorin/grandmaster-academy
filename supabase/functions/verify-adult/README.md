# Retired identity checks

This route remains only to reject requests from older clients. Requests reaching
the handler receive an empty HTTP 410 response. The handler reads no credentials,
request bodies or identity data and makes no network or database calls.

Keep gateway JWT verification enabled. Redeploy this inert function or remove
the previous deployment when releasing the change. Revoke any unused provider
credentials and retire callbacks separately. Never collect identity documents
by email or in chat.
