# Top-level make targets. `make demo` is the canonical one-shot entry point.
# On Windows without make, use the equivalent npm scripts:
#   npm run demo            (== make demo)
#   npm test                (== make test)
#   node scripts/load-test.mjs  (== make load-test)

SHELL := /bin/bash

.PHONY: help demo demo-down test typecheck build up logs ps load-test hyperswitch-up clean

help:
	@echo "Targets:"
	@echo "  make demo            Build + start stack + run the demo curls"
	@echo "  make demo-down       Stop the stack + remove volumes"
	@echo "  make test            Run Vitest (cost-aware-router)"
	@echo "  make typecheck       tsc --noEmit on both packages"
	@echo "  make build           Build Docker images only"
	@echo "  make up              docker compose up -d (no demo curls)"
	@echo "  make ps              docker compose ps"
	@echo "  make logs            docker compose logs -f"
	@echo "  make load-test       Run k6 load test (100 RPS x 60s)"
	@echo "  make hyperswitch-up  Start the with-hyperswitch profile"
	@echo "  make clean           docker compose down -v + remove dist/"

demo: build
	docker compose up -d
	node scripts/wait-ready.mjs
	node scripts/demo-curl.mjs

demo-down:
	docker compose down -v

test:
	npm test --workspaces --if-present

typecheck:
	cd cost-aware-router && npx tsc --noEmit -p tsconfig.json
	cd mock-connectors && npx tsc --noEmit -p tsconfig.json

build:
	docker compose build

up:
	docker compose up -d

ps:
	docker compose ps

logs:
	docker compose logs -f

load-test:
	node scripts/load-test.mjs

hyperswitch-up: build
	docker compose --profile with-hyperswitch up -d

clean:
	docker compose down -v --remove-orphans || true
	rm -rf cost-aware-router/dist mock-connectors/dist
