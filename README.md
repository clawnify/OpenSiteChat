# OpenSiteChat

**Your mascot, answering visitors on your own website.**

[![Deploy to Clawnify](https://app.clawnify.com/deploy-button.svg)](https://app.clawnify.com/deploy?repo=clawnify/OpenSiteChat)

Part of the [Clawnify v1 library](https://www.clawnify.com/v1/website-chat?utm_source=github&utm_medium=readme&utm_campaign=OpenSiteChat): working internal apps you add to your workspace and adapt to your business.

An open-source app template provided by [Clawnify.com](https://clawnify.com).

Most companies already have a character: the one on the van, the one in the
newsletter sign-off, the one everybody at the office calls by name. OpenSiteChat
puts that character on your website as an assistant, so a visitor at 22:00 gets
an answer instead of a contact form.

It answers from material you control, and nothing else. When it does not know,
it says so and takes a message rather than inventing something you will have to
honour later.

## How it works

```
Visitor on your site
  └─ one <script> tag → the mascot answers in about two seconds
       ├─ it knows the answer        → done, from your own words
       └─ it does not, or they ask   → the conversation waits for a person
                                        in your inbox, and you reply as you
```

Two modes, one setting:

- **It answers, you can take over.** The default. It handles what it knows, and
  anything else lands in your inbox. The moment you reply, it stays out of that
  conversation until you hand it back.
- **It takes messages, you answer everything.** The AI is never called. The
  widget is a live chat box wearing your character's face.

## What it does

- **One script tag, any site.** It renders in an isolated root, so your
  stylesheet cannot break it and it cannot leak into your page. No dependencies.
- **Grounded answers.** Everything it says comes from pages you point it at and
  notes you write. It is told to hand off rather than guess, and it is checked
  rather than trusted: an unparseable answer becomes a handoff, not a shrug.
- **Real people, in the same thread.** Take any conversation over and type as
  yourself. The visitor sees it on the page they are still standing on.
- **Picks up where they left off.** A visitor who opens another page, or comes
  back later in the same browser, finds the conversation as they left it, with
  any reply you wrote in between. A New conversation button starts a clean one,
  and the earlier one stays in your inbox.
- **Says it is an AI.** Every line the assistant writes is marked "AI assistant"
  in the widget's language, from the opening line, as the EU AI Act requires.
  Replies you type yourself are not. There is no setting that removes it.
- **Photos, when you want them.** Turn them on and a visitor can add up to
  three photos to a message, such as the broken part or the room. They are
  shrunk on the visitor's phone first, which also drops the location the camera
  wrote into the file. The assistant describes what it sees and passes anything
  that needs a proper look to you, and the photos sit in the conversation for
  you to open. They are kept in the app's own file storage and shown only to
  your team. Off by default.
- **In the visitor's language.** The widget's own words (the message box, the
  buttons, its notices) follow the assistant's language: English, Dutch,
  German, French, Spanish or Italian.
- **Who was asking.** Names and emails land on the conversation, so a good
  question becomes a lead rather than a log line.
- **Your character, not ours.** Name, picture, colour, opening line and house
  rules. Starter questions can belong to pages of your site: a visitor sees up
  to three, the ones for the page they are on first, in the order you drag
  them into. Pick a drawn face, or describe one and add your
  logo to have it drawn for you. Set the button's colour and where it sits on
  the page, and watch the preview change as you edit.
- **Limits that hold.** A copied snippet is useless on a site you did not allow
  (`*.acme.com` allows a domain with all its subdomains),
  one address cannot flood it, and a per-day ceiling means the worst case is a
  quiet mascot rather than a surprise bill.

## Run it locally

```bash
pnpm install
pnpm dev          # UI on :5173, API on :8787
```

`pnpm test` runs the checks. `pnpm typecheck` and `pnpm build` are the other two
gates.

The assistant needs a model key, which Clawnify resolves for you on a deployed
install. Locally, put `OPENROUTER_API_KEY` in `.dev.vars` if you want it to
answer; without one everything else still works and the mascot takes messages.

## What it knows

This is the screen that decides whether it is useful or embarrassing.

- **Read a page.** Give it one of your own URLs. It fetches it once and keeps
  the words. It is a snapshot, so add the same address again after you change
  the page.
- **Write something down.** The things that are true but are not on any page:
  what you do not do, how you price, who you are not for.

If it answers badly, the fix is here. There is no other place an answer can come
from.

## Where it may be used

A snippet is public: anyone who views the source of your site can read it. The
allowlist is what makes a copied one useless somewhere else, so a mascot with an
empty list answers nobody. That is the safe default, not a bug — put your domain
in it and the widget works, on that site and no other.

## Configuration

Everything is on the Settings screen. Two worth knowing about:

- **Answers per day.** The ceiling on how many times it will call the model in a
  day. Past it the widget keeps working and takes messages instead.
- **House rules.** Added to every answer it writes. Use it for the things you
  would tell a new hire on their first morning.
- **Photos.** Under Who answers. Each photo costs more to answer than a line of
  text, and photos can show people and homes, so think about who visits before
  you turn it on. A visitor can send 3 per message and 10 per conversation, and
  one assistant takes 200 a day across all conversations. The model looks at
  the 4 most recent in a conversation. Deleting the assistant deletes its
  photos.

<!-- clawnify:access:start -->
## Sign-in and access

On [Clawnify](https://clawnify.com), sign-in, access and roles are run by the platform, not written into this app: they are the code where one mistake exposes your data.

- **One sign-in for every app.** Your team signs in to Clawnify once. This app has no login page, password reset or user table of its own.
- **Private by default.** Only your workspace's members and agents can open it. Every other request is refused before it reaches the app's code. Owners can require two-factor sign-in.
- **People and roles.** Each request carries the verified person (`user(c)` from `@clawnify/app`), and `members(env)` (0.4.20 and later) lists the workspace with names, photos and roles. `hasRole(c, "admin")` keeps an action to admins on Team plans and above.
- **Public only where declared.** As shipped, `clawnify.json` opens these paths to anyone under `api.public_routes`: `/w/**` (GET), `/api/public/chat` (POST), `/api/public/messages` (GET), `/api/public/contact` (POST). Everything else stays private.

Running this app outside Clawnify? There is no sign-in in the code, so put your own in front of it. [How access works](https://docs.clawnify.com/concepts/apps/#who-can-open-your-app)
<!-- clawnify:access:end -->

## Licence

MIT.
