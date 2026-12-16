+++
schema_version = 1
id = "01MA002JCHWRSHA9XWHHJRTRER"
title = "Show the most recently pushed public projects first"
date = "2026-12-16"
status = "accepted"
tags = []
supersedes = []
superseded_by = []
depends_on = []
related_to = ["01M9Y4GP0DWWHV8QHTS2CN7TFG"]
+++
## Decision

Show projects in order of their latest public GitHub push by default. For a shared project, take the newest push across its repositories. Keep the reviewed order available as Featured. Use it to break ties and put projects with no push date after dated projects.

## Context

The catalogue covers projects at different stages. A reader returning to the site wants to see what changed. A new push is a public signal that also covers projects without releases. An automated change or a small documentation edit can move a project up.

## Consequences

The catalogue Worker reads only timestamps for approved public projects through a dedicated service binding. It sorts the built cards before sending the page. Visitors can open the demos without JavaScript. If the service is slow or unavailable, the Worker sends the reviewed order.

Add each new project to the public list and the private service’s list of allowed repositories. Visitor activity and private maintenance decisions have no influence on the order.
