# Local dev helpers + server deploy
#
# Local workflow:
#   make dev          → db + backend (Docker, detached) + Vite (foreground)
#   make rebuild      → rebuild backend image after Python / Dockerfile changes
#   make logs         → follow backend logs
#   make check        → TypeScript type-check (catches errors before Docker build)
#   make test         → run backend tests (sqlite, no docker)
#   make test-frontend → run frontend unit tests (Vitest, in Docker)
#   make seed-reset   → reload TimeMap data from backend/app/seed_data into the database
#   make images       → download record photos that are not on disk yet
#   make images-reload → load a new photo list from the seed data, then download what is missing
#   make links        → recompute related links from the records table
#   make search       → rebuild the search documents from the records table and embed them
#
# Server:
#   make deploy       → rebuild and start all 3 containers (frontend nginx, backend, db)

.PHONY: dev up rebuild down stop clean logs frontend frontend-install deploy test test-frontend check seed-reset stories-reload images images-reload links search search-check search-check-holdout search-graded help

.DEFAULT_GOAL := dev

## dev: start db + backend (Docker, detached) and run Vite in the foreground
dev: up _ensure-frontend-deps frontend

## up: bring db + backend up in detached mode (no rebuild)
up:
	docker compose up -d --wait db backend

## rebuild: rebuild backend image and bring db + backend up
rebuild:
	docker compose up -d --build db backend

## stop: stop db + backend (keeps containers and volumes)
stop:
	docker compose stop db backend

## down: tear down all containers (keeps volumes like pgdata)
down:
	docker compose down

## clean: tear down and wipe volumes (destroys the dev database)
clean:
	docker compose down -v

## logs: follow backend logs
logs:
	docker compose logs -f backend

## frontend: run the Vite dev server only (assumes db + backend are already up)
frontend:
	cd frontend && npm run dev

## frontend-install: install frontend deps (first-time setup)
frontend-install:
	cd frontend && npm install

_ensure-frontend-deps:
	@test -d frontend/node_modules || (echo "→ Installing frontend deps…" && cd frontend && npm install)

## deploy: rebuild and start all containers (server only, uses sudo)
deploy:
	sudo docker compose up -d --build

## check: run TypeScript type-check (catches errors before Docker build)
check:
	cd frontend && npx tsc --noEmit

## test: run backend pytest suite
test:
	cd backend && .venv/bin/python -m pytest

## test-frontend: run the frontend unit tests (Vitest) in the Node image the build uses; needs no local Node
test-frontend:
	docker build --target test --progress plain frontend

## seed-reset: wipe TimeMap tables and reload backend/app/seed_data (db + backend must be up)
seed-reset:
	docker compose exec backend python -m app.services.seed --reset

## images: download record photos listed in record_images into the uploads volume (db + backend must be up; safe to re-run)
images:
	docker compose exec backend python -m app.services.images

## stories-reload: replace the curated stories with backend/app/seed_data/stories.json (after editing it)
stories-reload:
	docker compose exec backend python -m app.services.seed --stories

## images-reload: replace the photo list with backend/app/seed_data/images.json (after scripts/fetch_images.py was re-run), then download what is missing
images-reload:
	docker compose exec backend python -m app.services.seed --images
	docker compose exec backend python -m app.services.images

## links: recompute every related link from the records table (db + backend must be up; safe to re-run)
links:
	docker compose exec backend python -m app.services.links

## search: rebuild every search document from the records table, with its hidden search words
##         (seed_data/search_glossary.json, search_names.json, search_words.json), and embed it (db + backend must be up; safe to re-run)
search:
	docker compose exec backend python -m app.services.search

## search-check: run the fixed list of test queries against journey search and print how many expected places each returns
search-check:
	docker compose exec backend python scripts/check_search.py

## search-check-holdout: the same check with the queries search was never tuned against (do not tune against them)
search-check-holdout:
	docker compose exec backend python scripts/check_search.py http://localhost:8000 scripts/search_queries_holdout.json

## search-graded: grade every journey stop of 60 queries against stored grades: how many fit, how many do not
search-graded:
	docker compose exec backend python scripts/grade_search.py

## help: list available targets
help:
	@grep -E '^## ' Makefile | sed 's/## /  /'
