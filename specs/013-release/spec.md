# Feature Specification: Release 1.0

**Status**: Implemented · **Date**: 2026-12-25

## Why

The page works, but nobody finds it: search engines see one address with four words on it. Only Chromium had been tried.

## Requirements

- **FR-1301** The first page says in one sentence what the project does.
- **FR-1302** A guide at its own address explains in words and pictures how to open a repository, read the city and map a pull request, and what does not work. It needs no script and follows the same content security policy.
- **FR-1303** Search engines get both addresses in the site map, a canonical address on each page, and facts about the application as JSON-LD. No numbers, ratings or quotes are invented.
- **FR-1304** Reading, following an import and going back work in Firefox and WebKit as in Chromium.
- **FR-1305** Whoever finds a mistake has a form that asks for the address, the browser and the numbers of `?stats`.

## Not part of it

Analytics, search console accounts and posts on other sites. The owner decides about those.
