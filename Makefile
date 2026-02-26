IMAGE_MOCK := aicc:mock
IMAGE_FRONTEND := aicc:frontend
EXPORT_DIR := dist/docker
BUNDLE_TGZ := $(EXPORT_DIR)/aicc-images.tgz
MOCK_TGZ := $(EXPORT_DIR)/aicc-mock.tgz
FRONTEND_TGZ := $(EXPORT_DIR)/aicc-frontend.tgz

.PHONY: build build-mock build-frontend up down ps logs export export-bundle export-mock export-frontend load load-bundle load-mock load-frontend

build: build-mock build-frontend

build-mock:
	sudo docker build -t $(IMAGE_MOCK) ./backend

build-frontend:
	sudo docker build -t $(IMAGE_FRONTEND) ./frontend

up:
	sudo docker compose up -d --build

down:
	sudo docker compose down

ps:
	sudo docker compose ps

logs:
	sudo docker compose logs -f

export: export-bundle

export-bundle: build
	mkdir -p $(EXPORT_DIR)
	sudo docker save $(IMAGE_MOCK) $(IMAGE_FRONTEND) | gzip > $(BUNDLE_TGZ)

export-mock: build-mock
	mkdir -p $(EXPORT_DIR)
	sudo docker save $(IMAGE_MOCK) | gzip > $(MOCK_TGZ)

export-frontend: build-frontend
	mkdir -p $(EXPORT_DIR)
	sudo docker save $(IMAGE_FRONTEND) | gzip > $(FRONTEND_TGZ)

load: load-bundle

load-bundle:
	gunzip -c $(BUNDLE_TGZ) | sudo docker load

load-mock:
	gunzip -c $(MOCK_TGZ) | sudo docker load

load-frontend:
	gunzip -c $(FRONTEND_TGZ) | sudo docker load
