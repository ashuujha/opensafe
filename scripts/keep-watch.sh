#!/usr/bin/env bash
# Saves the folder "watch" as the one and only commit of the branch "watch". The workflow "alarm" uses it.
# The checkout has left GitHub's own key for this repository in its settings, so there is none in here.
set -euo pipefail
tree=$(GIT_INDEX_FILE="$(mktemp -u)" bash -c 'git --work-tree=watch add -A . && git write-tree')
export GIT_AUTHOR_NAME=Ashutosh GIT_AUTHOR_EMAIL=186135145+ashuujha@users.noreply.github.com
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
commit=$(git commit-tree "$tree" -m "The newest reading, by the alarm")
git push -q -f origin "$commit:refs/heads/watch"
