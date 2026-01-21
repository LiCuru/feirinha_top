# Prisma Generated Folder Explanation
**Last Updated:** January 21, 2026

---

## What is `API/src/generated/`?

**Auto-generated folder** containing Prisma Client code and type definitions.

---

## How It's Created

### Source File:
```
API/prisma/schema.prisma
```

### Generation Command:
```bash
npx prisma generate
```

### Output Location:
```
API/src/generated/prisma/
```

---

## What Gets Generated

```
src/generated/prisma/
├── index.d.ts                           # TypeScript types (185KB)
├── libquery_engine-*.so.node           # Native query engine (17MB)
├── query_engine_bg.wasm                # WebAssembly engine (2.3MB)
├── client.d.ts                         # Client types
├── default.d.ts                        # Default exports
├── edge.d.ts                           # Edge runtime types
└── package.json                        # Package metadata
```

---

## When to Regenerate

Run `npx prisma generate` after:

1. ✅ Modifying `prisma/schema.prisma`
2. ✅ Pulling schema changes from git
3. ✅ Switching branches with schema differences
4. ✅ Initial project setup (`npm install` does this automatically)

---

## Key Points

| Property | Value |
|----------|-------|
| **Source** | `prisma/schema.prisma` |
| **Command** | `npx prisma generate` |
| **Output** | `src/generated/prisma/` |
| **In Git?** | ❌ No (listed in `.gitignore`) |
| **Edit manually?** | ❌ Never (will be overwritten) |
| **Auto-regenerate?** | ✅ Yes (during `npm install`) |

---

## Usage in Code

```typescript
// Import generated Prisma Client
import prisma from '../lib/prisma';

// Types are automatically available
const user: Usuario = await prisma.usuario.findUnique({
    where: { id: userId }
});
```

---

## Troubleshooting

### Types out of sync?
```bash
npx prisma generate
```

### Missing generated folder?
```bash
npm install  # Runs prisma generate automatically
```

### Schema changes not reflected?
```bash
npx prisma generate  # Regenerate client
npx prisma migrate dev  # Apply database changes
```

---

## Related Files

```
API/
├── prisma/
│   └── schema.prisma          ← SOURCE (edit this)
├── src/
│   ├── generated/
│   │   └── prisma/            ← OUTPUT (auto-generated)
│   └── lib/
│       └── prisma.ts          ← Uses generated client
└── .gitignore                 ← Excludes /src/generated/prisma
```

---

**Summary:** The `src/generated/` folder is automatically created by Prisma from `schema.prisma`. Never edit it manually—regenerate with `npx prisma generate` when the schema changes.
