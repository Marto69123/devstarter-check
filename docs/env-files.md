# Using .env and .env.example

Most projects need a few settings that change from one computer to another, such as a port or an API key. This guide shows how to keep yours private and still tell other people which ones they need.

## Two files, two jobs

| File | Contains | Commit it? |
| --- | --- | --- |
| `.env` | Your real values | No |
| `.env.example` | The same names, with empty or made-up values | Yes |

`.env`:

```dotenv
PORT=3000
API_KEY=your-real-key-goes-here
```

`.env.example`:

```dotenv
# Port of the local server
PORT=3000
# Create a key in your account settings
API_KEY=
```

## Set it up

1. Add these lines to `.gitignore` **before** you create `.env`:

   ```gitignore
   .env
   .env.*
   !.env.example
   ```

   The last line keeps the example in Git. Add one like it for `.env.sample` or `.env.template` if you use those names.

2. Create `.env.example` with every name your project reads.
3. Copy it to `.env` and fill in your values.
4. Check that Git ignores the real file:

   ```sh
   git check-ignore .env
   ```

   It should print `.env`. If it prints nothing, Git is not ignoring the file.

When you add a setting, add its name to `.env.example` in the same commit.

## What DevStarter Check tells you

If the project folder has a file such as `.env` or `.env.local`, the report shows a `local-env` note. Names that end in `.example`, `.sample` or `.template` do not count.

The note is a reminder, not an error. The checker looks only at file names:

- It never opens these files, so it does not know whether they contain secrets.
- It does not check whether Git ignores them, or whether they were committed before.
- It does not look for keys written in your code or in `.env.example`.

It is not a secret scanner, and a clean report does not prove that your repository has no secrets.

## If you already committed a secret

Deleting the file, or adding it to `.gitignore`, does not remove it from the Git history.

1. Replace the key first: revoke it with the service that issued it and create a new one. Treat the old one as public.
2. Stop tracking the file and keep your copy with `git rm --cached .env`, then commit.
3. If you also need to clean the history, follow GitHub's guide to [removing sensitive data from a repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
