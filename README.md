# cli

[![version](https://raw.githubusercontent.com/flowscripter/cli/badges/version.svg)](https://github.com/flowscripter/cli/releases)
[![build](https://github.com/flowscripter/cli/actions/workflows/release-bun-executable.yml/badge.svg?branch=main)](https://github.com/flowscripter/cli/actions/workflows/release-bun-executable.yml?query=branch%3Amain+is%3Asuccess)
[![coverage](https://raw.githubusercontent.com/flowscripter/cli/badges/coverage.svg)](https://github.com/flowscripter/cli/blob/badges/coverage.md)
[![license](https://raw.githubusercontent.com/flowscripter/cli/badges/license.svg)](https://github.com/flowscripter/cli/blob/main/LICENSE)

> Flowscripter command line interface

Work in progress.

## Binary Executable Usage

**NOTE**: The binaries are 10's of megabytes in size as the entire Bun runtime
is included.

#### MacOS

Via [Homebrew](https://brew.sh/):

`brew install flowscripter/tap/cli`

#### Linux

In a terminal:

`curl -fsSL https://raw.githubusercontent.com/flowscripter/cli/main/script/install.sh | sh`

#### Windows

Via [Winget](https://github.com/microsoft/winget-cli):

`winget install Flowscripter.cli`

Windows arm64 and x64 builds are supported.

#### Manual Install

You can download and extract the binary zip files from the
[releases](https://github.com/flowscripter/cli/releases)
page.

## Development

Install dependencies:

`bun install`

Test:

`bun test`

Run:

`bun run index.ts`

Compile binary:

`bun build index.ts --compile --outfile /tmp/cli`

Format:

`bunx oxfmt`

Lint:

`bunx oxlint index.ts src/ tests/`

## Documentation

### Overview

Sample mermaid diagram to test rendering in markdown:

```mermaid
classDiagram
    Foo <|-- Bar
```

## Design Records

- [Architecture decision records](design/adr/) for decisions specific to this repo
- [Change specs and plans](design/changes/) from the agentic development workflow

## License

MIT © Flowscripter
