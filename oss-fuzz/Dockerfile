FROM gcr.io/oss-fuzz-base/base-builder-javascript
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 https://github.com/VisionAIx/connector-manager $SRC/connector-manager
WORKDIR $SRC/connector-manager
COPY build.sh $SRC/
