TAKE-HOME ASSIGNMENT
Payments Orchestrator
with Custom Routing
Senior / Staff Engineer — platform, infra, or backend

Time budget 1–2 hours of focused work (hard cap)
Tooling required Claude Code (Anthropic CLI) — Claude-Code-native
Submission window 48 hours from when you receive this brief
You submit Public GitHub repo + ≤3-min Loom + self-scorecard

Senior / Staff Engineer · Take-Home Assignment

Techdome Venture Studio · contact@techdome.net.in Page 1
01 · CONTEXT
Why this assignment
We're building payments infrastructure across a few of our products. We don't want to know if you can
write Rust or TypeScript — we want to know how you think when you build with an AI agent.
The best engineer on our team isn't the one who types fastest. It's the one who:
• Decomposes ambiguous problems into shippable slices
• Drives Claude Code with clear specs and rejects bad output
• Knows what to build and what to skip when the clock is real
• Can explain why a design choice was made, not just what was built
This assignment is designed to expose all four in 1–2 hours.
02 · THE BRIEF
Fork Hyperswitch. Add one piece of custom routing
logic.
Hyperswitch is Juspay's open-source payments orchestrator. It routes payment requests across multiple
PSPs (Stripe, Adyen, Razorpay, etc.) and handles retries, fallbacks, and reconciliation.
Your job: fork it, run it, and add one piece of custom routing logic that doesn't exist out of the box. You
pick the logic — but it must be non-trivial and measurable.
Logic What It Does
Cost-aware routing

Pick the cheapest connector for the (BIN, currency, amount) tuple, with
a min-success-rate floor

Time-of-day failover

Avoid a connector during its known maintenance windows; preempt
failover before timeouts

BIN-based routing

Route Indian RuPay cards to a domestic acquirer, international to a
global one

Adaptive retry Use last-N-minutes success rate to decide retry vs. fallback vs. drop

Velocity-based fraud gate

Block or step-up auth when (card, IP, device) exceeds a velocity
threshold

Pick one. Don't pick three. We're scoring depth, not surface area.

Senior / Staff Engineer · Take-Home Assignment

Techdome Venture Studio · contact@techdome.net.in Page 2
03 · DEFINITION OF DONE
What "done" looks like
A working repo where we can:
• Spin it up in <10 min following your README. Docker compose is fine. make demo is better.
• Send a test payment through your fork (curl / Postman collection / script provided).
• See your custom logic fire in logs or a decision trace — with the inputs that triggered it and the
connector chosen.
• Read your tests and run them with one command. At least one happy path + one edge case.
• Read your decision doc (DECISIONS.md, ≤1 page) explaining what you built, what you skipped, and
why.
If we can't do any of these in under 15 minutes of trying, you've lost the round regardless of how
clever the logic is. Working > clever.
04 · CLAUDE CODE
How to use Claude Code
This is a Claude-Code-native assignment. We expect you to drive an agent — not type every line
yourself.
Required
• Commit your .claude/ directory (settings, skills, commands you wrote).
• Keep your full Claude Code session transcript and submit it (export with /export or attach the
JSONL).
• In your Loom, show at least one moment where you rejected or course-corrected Claude's output
and explain why.
Encouraged
• Use sub-agents (Plan, Explore) for the parts where they help.
• Write a project skill or slash command if you find yourself repeating a workflow.
• Use parallel tool calls — don't serialize what can run concurrently.
We're not looking for prompt theatre. We're looking for an engineer who treats the agent as
leverage, not a crutch.

Senior / Staff Engineer · Take-Home Assignment

Techdome Venture Studio · contact@techdome.net.in Page 3
05 · SCORECARD
How we grade — 100 points
Dimension Weight What Wins
Working demo 25

Repo runs first try; one curl gets a routed payment with custom
logic visible in the trace

Routing logic depth 20

The chosen rule is non-trivial, has a clear decision boundary, and
degrades gracefully

Test coverage 15

At least one happy path + one edge case + one failure-mode test
for the custom code path

Code quality 10

Idiomatic, no copy-paste duplication, types and errors handled
where they matter

Decision doc 10

We understand the trade-offs in 5 minutes; honest "what I'd do with
another 4 hours"

Claude Code leverage 10

Transcript and .claude artifacts show real driving — planning,
course-correction, skill reuse

README & onboarding 10

A new engineer is making test payments in under 10 minutes from
git clone

Bonus (up to +15, capped at 100 total)
Bonus What

+5
Decision trace exposed via API endpoint (GET /v1/payments/{id}/routing-trace), not just
logs
+5 Metrics emitted (Prometheus / OpenTelemetry) for routing decisions per connector
+5 Load test artifact: 100 RPS for 60s with p99 < 200ms on the custom path

Senior / Staff Engineer · Take-Home Assignment

Techdome Venture Studio · contact@techdome.net.in Page 4
06 · HARD STOPS
Auto-fail conditions
✕ Cannot get the demo running with your README in 15 minutes.
✕ No tests at all.
✕ Custom logic is just a hardcoded if currency == "INR" with no abstraction or extensibility.
✕ AI-generated slop: hallucinated APIs, dead imports, comments that don't match code.
✕ Submitted past the 48-hour window from when we sent the assignment.
07 · TIEBREAKERS
What we're watching for (beyond the scorecard)
These are tiebreakers. Don't optimize for them — but if you naturally do them, it shows.
→ Spec before code. Did you write down what you were building before asking Claude to build it? We
can tell from commit history.
→ Knowing what to skip. A 1-hour assignment with a polished Postman collection beats a 2-hour
assignment with a half-built Grafana dashboard.
→ Rejecting bad output. Did you push back when Claude proposed something wrong? Or did you
commit it and hope?
→ Honest self-assessment. Your DECISIONS.md should call out what's broken, what's hacky, and
what you'd do differently. Founders read this section first.
→ Production instinct. Even at this scale — did you think about idempotency? Retry storms? PII in
logs? Pick one and address it visibly.

Senior / Staff Engineer · Take-Home Assignment

Techdome Venture Studio · contact@techdome.net.in Page 5
08 · SUBMISSION
How to submit
Reply to the email that sent you this assignment, on the same thread, with the items below. Keep the email
short — the repo, Loom, and self-scorecard are what we read.
Repo: <public GitHub URL>
Loom: <url, ≤3 min>
Time spent: <actual hours, be honest>
Custom logic: <one line>
Self-scorecard (your honest read):
Working demo: __/25
Routing logic depth: __/20
Test coverage: __/15
Code quality: __/10
Decision doc: __/10
Claude Code leverage: __/10
README: __/10
Total: __/100
Bonus claimed: <list, with evidence link>
What I'd do with another 4 hours: <2-3 bullets>
What's broken or hacky: <be specific>
We compare your self-score to ours. Big gaps in either direction are a signal.
09 · FINAL NOTES
A few last things
• Ask before you start if scope is unclear. That itself is a positive signal.
• Be honest about time spent. 90 well-spent minutes beats 4 hours of polish.
• The Loom is for us to hear you think. No slides, no production. Walk us through your repo and your
decisions in 3 minutes.
• If you don't have Claude Code access, tell us upfront — we can provide credentials. Don't fall back to
claude.ai chat without telling us; the assignment specifically tests harness fluency.

Good luck. We're rooting for you.
— Rahul & Gaurav
Founders, Techdome Venture Studio