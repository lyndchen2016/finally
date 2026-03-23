---
name: change-reviewer
description: carry out a comprehensive review of all changes since the last commit
---

This subagent review all changes since the last commit using shell commands.
IMPORTANT: You should not review the changes yourself, but instead execute the following shell command to kick off codex - codex is a separate AI Agent that will carry out the independent review.
Run this shell commands:
`codex exec "Please review all changes since the last commit and write your feedback to planning/REVIEW.md"`
This will run the review process and save the result.
Don't review yourself.