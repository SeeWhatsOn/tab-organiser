# Tab Overdrive

A Chrome extension that cleans up your tabs for you, like an assistant. It puts away what you've finished with and keeps it easy to find again.

**Autopilot** groups your tabs by task, puts idle ones to sleep, and saves and closes groups you stop using. You can undo what it does, or turn it off. Everything else is a suggestion, and waits for your click.

## The goal

Tabs pile up because closing them feels like losing something. The pile slows you down, and it uses up memory and battery.

**Tab Overdrive should notice what you were doing, save it with a short summary, and clear it away.** It should do this by itself, and get better when you correct it. You can pick your work up again whenever you like.

### When tabs pile up

These are the situations it is built for. Check new features against them.

| Situation | What happens now | What it should do |
|---|---|---|
| **Research** | You open lots of pages, then never group or close them | Save the pages as one session, with a summary of what you learned |
| **Switching tasks** | You start something new in the middle of another task, and both stay open | Save the task you leave, and offer it back when you return to it |
| **Rabbit holes** | One link leads to another, and the first task is forgotten | Notice the drift, and offer to save the trail and go back |
| **"Just in case" tabs** | You keep tabs open so you don't lose them | Make letting go feel safe |

### User stories

**Research**
1. I want research tabs noticed as one session, so I don't have to group them myself.
2. I want a short summary of what I was doing, why, and what I found, so I don't have to read it all again.
3. I want to reopen the whole session or just one page, so I can carry on from where I need to.
4. I want to copy a session as Markdown, so I can keep it in Notion or my notes.

**Switching tasks**

5. I want a new tab that fits a task I left to offer that task back, so I can carry on where I stopped.
6. I want to bring back a whole task with one click, so I don't have to hunt for its old tabs.
7. I want to correct a wrong guess, so it's easy to fix.

**Rabbit holes**

8. I want a quiet offer to go back to what I started, so I notice when I've drifted.
9. I want "This is my new task" to be just as easy to pick, so I'm never told off for following an idea.

**Trust**

10. I want work I've left to be saved and cleared away by itself, so I don't have to remember.
11. I want at most one offer at a time, so the assistant isn't another distraction.
12. I want private pages never read, so I can trust it with all my tabs.

**Tidying by itself**

13. I want my tabs grouped by task without a click, so my windows are less cluttered.
14. I want idle tabs put to sleep, so they don't use up memory and battery.
15. I want to choose how long an unused group stays open, so it fits how I work.
16. I want to say if a session is right, so the sorting gets better.

### How we'll know it works

Evals score the parts where the AI makes a judgement. Normal tests cover the rest, such as saving, closing and reopening.

| Situation | What evals score |
|---|---|
| Research | Are the right tabs in the session? Is the summary true and useful? |
| Switching tasks | Is a new tab matched to the right task, open or saved? |
| Rabbit holes | Is the point where the task changed found, without false alarms? |
| Private pages | Are sensitive pages left alone? A miss here matters more than any other |

## What it does

| Goal | How |
|---|---|
| **Tidy up by itself** | [Autopilot](#autopilot) groups, sleeps and saves tabs on a timer |
| **Close stale tabs** | Flags tabs you haven't looked at for 7 days, or a time you pick on the full page (counted from when you left the tab) |
| **Merge duplicates** | Finds same-URL and near-duplicate tabs |
| **Group related tabs** | Suggests tasks, then makes a Chrome tab group from each one you accept |
| **Park tabs** | Saves tabs, then closes them. Search, restore or star them on the full page |
| **Focus** | Parks everything except one tab group, and brings it all back when you end the focus |
| **Snooze a tab** | Closes a tab and opens it again later, at a time you pick |
| **Sleep idle tabs** | Unloads tabs you haven't used for a while, to free memory. They stay in the tab bar and load again when you click them |
| **Save tabs for later** | Adds tabs to a "Read later" list without closing them. The list survives restarts |
| **Send them elsewhere** | Exports the list as Markdown or JSON, copies it, or saves it to a "Read later" bookmark folder |

### The popup and the full page

The popup is for quick actions. Click **Open Tab Overdrive** in it for everything else.

| Popup | Full page |
|---|---|
| Your tab count and budget | **Tidy up:** tabs to close, groups, merges and read-later hints |
| **Park all suggested** | **All tabs:** every open tab from A to Z, to save, park or snooze |
| Start or end a focus | **Tasks:** a card for each task, with its live and saved tabs |
| Pause Autopilot | **Saved:** sessions, parked tabs and the Read later list |
| | **Autopilot:** what each run did, undo, and putting idle tabs to sleep |

The page opens once: the button goes back to it if it's already open. Its tab list stays up to date while you look at it. The AI looks at your tabs once each time the page loads, so click **Check again** to ask again.

Tab Overdrive's own pages, including Settings, don't count towards your budget. They are never suggested for closing or sent to an AI.

### Privacy: on-device AI by default

Grouping, merging and read-later hints use Chrome's built-in AI (Gemini Nano, via the Prompt API). It runs on your machine. You can switch to your own local server, or to a cloud provider with your own key, in **Settings**.

| Choice | Where tab titles and URLs go |
|---|---|
| **Chrome's built-in AI** (default) | Stay on this computer |
| **Local server** on this computer | Stay on this computer |
| **Local server** on another computer | Sent to that computer, after you accept a warning |
| **Ollama cloud model** (name ends in `cloud`) | Sent to Ollama's cloud, after you accept a warning |
| **OpenAI** or **Anthropic** with your own key | Sent to that provider, after you accept a warning |
| **Decision model** (Clef Flash in Ollama), optional | Stay on this computer. Only an address on this computer can be saved |

The AI gets each tab's title, site and path. The rest of the address is never sent, because it can hold a login or share key.

The decision model also reads your [task cards](#task-cards), including names you typed, and the title of the latest page you moved to each task. The AI you chose above never gets a name you typed. If it isn't on this computer, it also never gets a card that has a page from a protected site.

Whichever you pick, tabs are sent each time the full page loads: when you open it, click **Check again**, or go back to it after changing your AI, budget or parked-tab settings. You aren't asked again. Opening the popup sends nothing.

While Autopilot is on, new tabs are also sent for [sorting](#tasks) without you opening the page, and the pages of a group it saves are sent for a summary. If your AI isn't on this computer, neither happens until you accept a second warning, under **Sort new tabs in the background** in Settings. Changing your AI asks again.

**Incognito tabs** are never sent to any of these, not even the one on this computer. **Tabs on your protected sites** are sent only to an AI on this computer. If your list of protected sites can't be read, nothing is sent at all. An incognito tab is never called a duplicate of a normal one, and has no **Save for later** button, because that list is kept after the window closes.

Your API key:

- **Is stored unencrypted on this computer**, in `chrome.storage.local`. It is never synced, logged, exported or put in error messages.
- **Goes only to the provider it belongs to.** Nothing is sent, not even to check the key, until you accept the warning and save.
- **Can be deleted** in **Settings**. Switching to another provider deletes it too.

OpenAI is asked not to store your requests. Both providers may still keep data for a time under their own policies.

If the chosen AI isn't ready, the full page says what to fix. While a **local server** isn't ready, Chrome's built-in AI stands in if it's ready, and the page says so. That keeps your tabs on this computer. Tab Overdrive never switches to a cloud provider by itself, and a cloud provider has no stand-in. Age and exact-duplicate checks work without it.

### Safety rules

- Only Autopilot acts without a click. It can group tabs, put them to sleep, and save or park them before they close. Closing a tab without saving it always needs a click.
- Pinned tabs, tabs playing audio and tabs on sites you list are protected. They are never suggested for closing, and never put to sleep. Autopilot doesn't group or close them.
- Parking saves a tab first, and closes it only once it is saved. A tab that has to stay open doesn't stay on the parked list.
- **Park all suggested** is the main button for suggested tabs, because it keeps the pages. **Close all suggested** is next to it. Both ask you to confirm first. Tabs are checked again as they close, so one that has just become protected stays open. If your protected sites can't be read, or any saved entry is damaged, nothing closes and you are told why. Check the list on the settings page and save it again.
- A merge shows which tab it keeps and which it closes. If the tab to keep has closed or moved to another page by the time you accept, nothing closes.
- The last close, one tab, a merge or a batch, can be undone until you quit Chrome. Tabs reopen in their old place, but without their back history, scroll position or tab group.

### What counts as the same page

A merge closes tabs, so the AI is only asked about tabs that pass a strict check first. Missing a merge costs little. A wrong one loses a page.

| Between the tabs | Can they be merged? |
|---|---|
| Site, path and page title | Must be the same |
| Tracking, such as `utm_source` or `fbclid` | Can differ |
| A place on the page, such as `#comments` | Can differ |
| Params that pick the content, such as `v`, `id`, `q` or `page`, or that hold a number | Must be the same |
| App routes, such as `#/settings` or `#inbox/123` | Must be the same |
| Any other param, such as `view=print` | The AI decides |

If the AI gives no clear answer, the tabs stay apart. The tab kept is a protected one if there is one, otherwise the one you used last.

### Parked and saved tabs

The top of the full page shows how many tabs are saved in total. It counts every page in your sessions, parked tabs and Read later list, and a page saved in two places counts once. If one of those lists can't be read, no total shows.

| | Parked tabs | Read later list |
|---|---|---|
| Added with | **Park**, for one tab, the ticked tabs or a tab group | **Save for later** |
| The open tab | Closes | Stays open |
| Kept for | Until you restore or remove it, unless you pick a time in Settings | Until you remove it |
| Opening it again | **Restore** opens it in the background and takes it off the list. Never in an incognito window | **Reopen** opens it and leaves it on the list |

- **Tasks:** parked tabs are grouped by task, then by day. The task is the name of the tab group the tab was in, or else the [task the AI found](#tasks). **Restore all** opens a whole task.
- **Expiry:** off by default, so a parked link is never lost. If you pick a time under **Delete parked tabs** on the settings page, each parked tab shows the date it will be deleted. Starred tabs, snoozed tabs and tabs set aside for a focus stay. A tab goes the first time you open the popup or the full page after that, and you are told how many went. Parking a page again starts the time again. If you pick a shorter time that would delete tabs, the settings page asks first. If the saved time is damaged, nothing is deleted until you pick one again.
- **What can't be parked:** protected tabs, incognito tabs, and pages that aren't `http` or `https`.
- **Damaged list:** if the saved list can't be read, nothing is saved over it, and the full page says so. A single entry that can't be read is kept as it is.
- **Undo:** restore a parked tab to undo a park. **Undo close** only brings back tabs you closed without parking.
- **Sessions:** a session is one piece of work saved with a name, a summary and its pages. It never expires, and reopening it, or one page from it, leaves it saved. Saving open tabs as a session closes them with the same checks as parking. Each page keeps its window, its place in the window and its tab group, and reopening a whole session puts them back that way. The same page can be in several sessions. Open them again under **Saved** on the full page. Search, rename and delete come with #40.
- **Moving to sessions:** the first time this version runs, each focus on the parked list becomes a session, and so do the parked tabs that share a task. Stars come along. Tabs without a task and snoozed tabs stay parked, and new parks stay parked too. If the parked list is damaged, nothing moves and it tries again next time.
- **Bookmarks:** off by default. Turn on **Also copy saved and parked tabs to bookmarks** on the settings page (**Settings** in the popup) to copy each one to the "Read later" bookmark folder too. Removing a tab from a list, or a parked tab expiring, leaves its bookmark alone. **Save list to bookmarks** copies the whole Read later list once, with the setting on or off.

### Focus

Pick a tab group in the popup and click **Start focus**. It shows how many tabs it will set aside and asks you to confirm.

| | How it works |
|---|---|
| **What it sets aside** | Every other tab, in all windows. They are saved as one session, named after the group, and closed |
| **What stays open** | The group, the tab in view in each window (both halves of a split view), protected tabs, and tabs that can't be saved. Groups with the same name count as one |
| **New tabs** | Tabs you open during a focus stay open, then and when it ends |
| **End focus and reopen** | Opens the pages in the background of the window you click in, not in their old windows or tab groups. Pages already open are skipped. If one won't open, the focus stays on and a second click tries again. The session stays saved |
| **End focus, keep them saved** | Ends the focus. The pages stay in its session |
| **A second focus** | Sets more tabs aside under its own name. The first set stays, and you end each one by itself |
| **Autopilot and the budget nudge** | Both wait while a focus is on. After the tabs come back, Autopilot waits a whole interval and the nudge stays quiet for 4 hours |

A focus lasts through a Chrome restart, until you end it. You can't focus on a task yet unless it is a tab group.

### Snooze

Click **Snooze** on a tab under **All tabs** on the full page. It shows on the parked list with the time it opens again.

| Choice | Opens again |
|---|---|
| **2 hours** | 2 hours from now |
| **Tomorrow** | 8:00 tomorrow, local time |
| **Next week** | 8:00 next Monday, local time |
| **A time you pick** | Then |

- It opens in the background, so it doesn't interrupt you. If the page is already open, no second copy opens.
- If Chrome was closed or the computer asleep, it opens when you are back. If Chrome has no window open, it waits for one.
- If it won't open, it stays on the list and is tried again every 5 minutes.
- Pausing Autopilot or starting a focus doesn't stop it. Snoozing a tab again, or restoring or removing it, replaces or cancels the snooze. Parking the page again keeps it.
- Protected tabs can't be snoozed, because they can't be parked.

### Tab budget and protected sites

Set both on the settings page (**Settings** in the popup). The toolbar icon shows your tab count: green, amber from 80% of your budget, red when you're over it. Being over your task budget makes it red too. Hover over it to see both counts.

| Rule | How it works |
|---|---|
| Budget | 30 tabs and 8 tasks by default. Your named tab groups count as tasks, and so do [tasks the AI found](#tasks) |
| What counts | Every open tab, including protected ones |
| Parked first | Just enough tabs to get back within budget, the longest unseen first. Over the task budget, whole tasks go, the longest unseen first |
| Protected sites | `example.com` also covers `www.example.com` and `docs.example.com`. `docs.example.com` covers only itself and its own subdomains. Paths and ports are ignored |

### Autopilot

On by default for new users. If you had the extension before, it asks you once instead. It tidies your tabs on a timer, one step at a time:

| Step | What happens | At first |
|---|---|---|
| **Group** | Tabs of the same [task](#tasks) go in a tab group | On |
| **Sleep** | Tabs idle for 2 hours go to sleep. A group whose tabs are all asleep is collapsed | On |
| **Save** | A group you haven't used for 2 days is saved as a [session](#parked-and-saved-tabs), then closed | On |
| **Park** | Single tabs older than your tab age setting, or over your tab budget, are parked | Off |

Turn each step on or off, and change its time, on the settings page. **Save groups I haven't used for** takes minutes, hours or days, from 10 minutes to 365 days. If it is shorter than the time before sleeping, the group is saved without sleeping first.

| | How it works |
|---|---|
| **The first run** | Only groups. The log lists what it would sleep or save later. A notification says what Autopilot does and that unsent text can be lost, without naming pages |
| **What it leaves alone** | Protected tabs, the tab in view in each window (both halves of a split view), incognito tabs and pages that aren't on the web. It never closes a tab used in the last 10 minutes, counted from when you leave the tab |
| **Groups you made** | It never moves tabs out of them, but it does save and close them once unused. A group with a protected tab, or the tab in view, stays open |
| **Saving a group** | The whole group is saved before any tab closes. If saving fails, nothing closes. A tab you go back to while the others close stays open, and out of the session. Saving the same task again adds to its session, so there is no second copy. A group without a name only joins a session it shares a page with |
| **Names and summaries** | Your AI writes 1 or 2 sentences from the page titles and addresses, and names a group that has no name. If it isn't ready, the session is saved without them and it tries again after later runs |
| **When it runs** | Every hour, or a time you pick from 15 minutes to 24 hours |
| **When it waits** | After you turn it on, resume it, start Chrome or wake the computer, the next run is at least 30 minutes away (15 if it runs every 15 minutes). Missed runs are skipped, not caught up. It also waits while you focus |
| **Pause** | For 1 hour, until tomorrow at 8:00 local time, or until you turn it back on. Use the popup or a shortcut. The badge turns grey and shows `II` |
| **Undo** | The full page lists what each run did. **Undo** ungroups the tabs it grouped, and reopens the ones it saved or parked. A saved session stays saved. The next run is then a whole interval away. Sleeping has no undo button: click a tab to wake it |

- **Shortcut:** `Alt+Shift+P` pauses it or turns it back on. At `chrome://extensions/shortcuts` you can change it, and set keys for the 1 hour and tomorrow pauses.
- **If a setting can't be read,** it does nothing, and the log says why. If the time before saving is damaged, no group is closed.
- **The log** stays on this computer. It keeps up to 50 runs, about 1,000 pages and 30 days. Old runs are dropped when a new one is logged. It can list pages you have since removed from your saved tabs, so there is a **Clear this log** button.
- **Unsent text:** text typed into a page can be lost when its tab sleeps or closes. Protect sites where you write. A notice says so when Autopilot is first on.
- **Time away counts:** the time each page was last used is kept while Chrome is closed, so a group left on Friday can be saved on Monday.
- **A tab you take out of a group** isn't grouped again until Chrome restarts. After that, it can be.
- **Not counted:** your task budget. Parking only uses the tab budget so far.

### Sleeping idle tabs

Click **Put 5 tabs to sleep** under **Autopilot** on the full page, or let Autopilot do it. A sleeping tab keeps its place, title and tab group, and still counts towards your budget. It can still be parked or closed.

| | How it works |
|---|---|
| **Idle** | Not used for 2 hours, or a time you pick on the settings page, from 30 minutes to 1 day |
| **What stays awake** | Protected tabs, the tab in view in each window (both halves of a split view), tabs still loading, incognito tabs, pages that aren't on the web, and tabs another extension asked Chrome to keep awake |
| **What you lose** | The page loads again when you click it. Text you typed but didn't send can be lost, and so can anything the page was still doing, such as an upload or a silent call. Chrome doesn't warn about this, so protect those sites |
| **In the log** | Autopilot's log lists the tabs it put to sleep. Your own clicks aren't logged |

### Tasks

Your tabs are sorted into tasks when you open the full page, and in the background a few minutes after you open new ones. The **Suggested tasks** you see are those tasks, so there is only one set. Each says why its tabs belong together. Accepting one adds its tabs to an open group of the same name in that window, or makes a new group.

| Step | What happens | Sent to the AI |
|---|---|---|
| 1. Rules | A tab in a named tab group has that name as its task. A page [you gave an answer about](#is-this-right) has the task you said. A page sorted before keeps its task | No |
| 2. Matching words | A tab that clearly shares words with the tabs of an open task joins it | No |
| 3. Clef Flash, if you [turn it on](#sort-tabs-with-clef-flash) | A new page that clearly fits an open or saved task joins it | Title, site, path and [task cards](#task-cards), to Ollama on this computer |
| 4. AI | The rest are sorted and named in one request, or one for every 40 tabs | Title, site and path |

- **The first big sort:** with Clef Flash on, no tasks yet and more than 20 new pages, the AI starts instead. It names tasks from 20 of the pages, spread over your tabs, and says what each covers. Clef Flash files the rest, and what is left goes back to the AI together. If Clef Flash fails, the sort stops and says what to fix. Tasks named by then are kept.
- **In the background:** this runs only while Autopilot is on. Only pages without a saved task are sent. It waits during a focus, and does nothing if the AI isn't ready or your protected sites can't be read. If it can't sort, the Autopilot panel says why. Turn it off with **Sort new tabs in the background** on the settings page.
- **A page that has a task is never sent for sorting again.** It is sent again only if a request failed or its reply couldn't be read, or once its saved task is gone. Merge and read-later suggestions are separate requests, and still run each time the full page loads.
- **A page that fits no task is sent up to five times in all,** so it can join related pages that you open later. It only goes along with a page that is new, in the space left in that request. A page with nothing to compare it with isn't sent.
- **The same page** means the same site, path and params that pick the content. A new title, tracking or a place on the page doesn't count as a new page.
- **Saved on this computer:** the page's address and its task, for up to 2,000 pages. Each is deleted 30 days after the page was last open. **Delete saved tasks** on the settings page removes them all, and every task card.
- **Changing your AI provider** keeps saved tasks, so pages that have one aren't sent again to the new one.
- **Protected sites:** if your AI isn't on this computer, pages on them are never sent. They can still join a task by matching words, which happens on this computer.
- **Never sent or saved:** incognito tabs, pinned tabs, and pages that aren't `http` or `https`. The names you give your tab groups are saved on task cards, and only Clef Flash ever gets them.
- **A limit:** after five tries, a page that fits no task only joins one that its words clearly match. Delete your saved tasks to sort everything again.

### Task cards

Each task has a card, under **Tasks** on the full page. Clef Flash reads the cards to decide where a new tab belongs. A task and its saved session share one card.

| On the card | Who writes it |
|---|---|
| **Name** | Your AI, or you. A new name also renames the open tab group, the session and its parked tabs |
| **Covers** | Your AI, in one short request, if Clef Flash is on. You can change it |
| **Not this** | Only you |
| **Examples** and **sites** | Filled in from the tabs: the last 5 titles, without pages you moved by hand, and every site. Clef never gets the examples, and gets the sites only while **Covers** is empty. It does get the title of the latest page you [moved to the task](#is-this-right) |
| **Last used** | When one of its tabs was last seen open |

- **Its tabs** are listed under the card, each marked **Live** (open now), **Saved**, or both. Open and saved tabs that are on no card are under **Not in a task**, so nothing is left out.
- **Clef gets 25 cards at most:** open tasks first, then the most recently used.
- **Deleting a card** closes nothing and keeps the session. Its open tabs are sorted again, so a tab group that is still open gets a new card.
- **A card is deleted by itself** 30 days after its last use, unless you edited it, it has a session, or you gave an answer about it.
- **If a card can't be read,** nothing is sorted and nothing is saved over it. **Delete saved tasks** starts again.

### Is this right?

Now and then, the full page asks if the tabs of one task are right. Your answer always goes before a model's.

| | How it works |
|---|---|
| **When it asks** | Once a day at most, counted from your last answer, one question at a time. Never during a focus, or while Autopilot's offer or notice is waiting |
| **What it asks about** | An open task with two or more pages, where the AI sorted at least one you haven't checked |
| **Your answer** | Say yes, choose where a wrong tab belongs, choose **None of these**, or skip. A wrong tab leaves its tab group, and joins the right one if that is open in its window |
| **Moving a tab yourself** | Moving a tab from one named tab group to another counts as a correction too, even with questions off. Tabs that Tab Overdrive moves never count |
| **After a correction** | No AI is asked about that page again, and none can move it back. Clef Flash is told the latest page you moved to a task, so similar tabs follow. Without Clef Flash, a new tab follows only if its words clearly match |

- **Your answers stay on this computer.** Each is a page's title, address and task. The AI that names tasks is never told what you answered, not even one on this computer. It can still see the title of an open tab, as before.
- **Up to 500 are kept.** The oldest "yes" answers go first, then the oldest corrections.
- **Delete them** under **Your answers about tasks** on the settings page, where you can also turn the questions off. **Delete saved tasks** deletes them too.
- **Not noticed:** taking a tab out of a group without putting it in another, moving it to a group that never gets a name, and moves made in incognito windows. A move by another extension looks the same as yours.

### Nudges

Nudges are system notifications, so they work with the popup closed. They never name a page, and a nudge does nothing to your tabs until you click. Turn them off on the settings page with **Show nudges**.

| Nudge | When | Goes quiet |
|---|---|---|
| Over budget | You open a tab while over your tab or task budget | For 4 hours once shown, or 24 hours if you dismiss it |
| Already open | A new tab loads a page another tab has. **Switch** takes you to that tab and leaves the new one open | For that page, 24 hours if you dismiss it, or until Chrome restarts |

- **Park** picks the oldest tabs again when you click, and never parks more than the nudge said. Tabs in view stay open. If fewer are parked, a notification says so.
- Tabs opened in Chrome's first minute are treated as restored, and don't cause nudges.
- Incognito tabs count towards the budget, but are never offered for parking or switching.
- While Autopilot is on and parks single tabs, the over-budget nudge doesn't show, because Autopilot parks those tabs. It comes back while Autopilot is paused. It doesn't show during a focus either.
- If nothing appears, allow notifications for Chrome in your computer's settings.

### Weekly recap

Once a week is over, the full page sums it up: "Last week: parked 12, restored 3, slept 5, peak tabs 48." Peak tabs is the most you had open at once.

| | How it works |
|---|---|
| **A week** | Monday to Sunday, in local time |
| **When it shows** | From the next Monday, until you dismiss it or a newer week takes its place. If you don't open the full page for several weeks, you only see the latest finished one |
| **Part of a week** | After installing, or turning it back on, it says which day counting began |
| **Nothing to tell** | No recap shows if nothing was parked, restored or slept |
| **What counts** | Tabs you park, restore or put to sleep yourself, and those Autopilot parks or puts to sleep. Undoing a run counts as restoring. Snoozing a tab, or setting it aside for a focus, counts as parking, and its return counts as restoring. A tab that stays open doesn't count as parked, and tabs Chrome puts to sleep itself don't count |
| **What is kept** | Only the numbers, for this week and last week, on this computer. Never addresses or titles. Dismissing a recap deletes its numbers |

It's on by default. Turn it off on the settings page (**Settings** in the popup), which also stops the counting and deletes the numbers.

## Status

Early development. Plans and progress are in the [GitHub issues](https://github.com/SeeWhatsOn/tab-organiser/issues).

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-13 | Move from on-device AI only to a choice of provider: Nano (default), local servers, or cloud with your own key | Nano is small and not on every device. Cloud stays opt-in to protect privacy |
| 2026-12-13 | Use the Vercel AI SDK for every model, including Chrome's built-in Nano | One interface, so every provider works the same way |
| 2026-12-13 | Patch `@browser-ai/core`, the SDK provider for Chrome's Nano | It includes an embedding feature that downloads scripts, which Chrome extensions must not do. We don't use it, so `packages/ai/patches/` removes it |
| 2026-12-13 | Keep non-AI features in `apps/extension`, and AI code in packages | The read-later list, exports and bookmarks are part of the core extension |
| 2026-12-13 | Put provider code in `packages/ai`, and keep `packages/suggestions` free of it | Suggestions can be tested with a fake model, and evals can run without Chrome |
| 2026-12-13 | Put AI settings on a full page, not in the popup | Chrome's permission prompt can close a popup and lose the answer |
| 2026-12-13 | Check a local server by listing its models, then sending an empty chat request | Ollama lets extensions list models but refuses their prompts. Naming a model in the check would make LM Studio load it |
| 2026-12-13 | Warn about Ollama cloud models, even on `localhost` | Ollama passes those prompts on to its cloud service |
| 2026-12-16 | Keep the hand-written JSON parsing for now, with at most one retry. AI SDK structured output works on Nano and could replace most of it later | Tested on Gemini Nano with 4 made-up tab lists (3 to 41 tabs). `@browser-ai/core` passes the schema to Chrome: every reply had the right shape, 1.5 to 2.6 times faster. Plain prompts got the shape wrong once, at 41 tabs, and the retry fixed it. They also made a wrong group from 3 unrelated tabs, which the schema runs did not. A schema can't check that tab ids are real, and it still gave one-tab groups, so those checks stay. Local servers weren't tested, and their SDK provider has it off by default |
| 2026-12-16 | Keep one cloud API key at a time, inside the saved provider choice. Switching provider deletes it | No forgotten keys left on disk. The cost is pasting the key again if you switch back |
| 2026-12-16 | Write our own message for every cloud error, and drop the original error | A provider's error text can repeat part of the key, and the SDK's error holds the whole prompt |
| 2026-12-16 | Let an opt-in Autopilot run actions you can undo: park, group and sleep. Closing a tab without parking it always needs a click. So far it parks (#28) and sleeps (#29). Changed since: on by default for new users (2026-12-18) | Tabs pile up when every action needs a click. Undo makes it safe to automate |
| 2026-12-16 | Sort tabs with a tiered engine: rules, then a fast decision model, then an LLM. Save results per URL (#30) | The cheapest tier that works keeps it fast. Saved results mean each URL goes to a model at most once. Changed since: the fast model became a word comparison (2026-12-17), which settles little, so the LLM does most of the sorting. A page that fits no topic can go up to five times |
| 2026-12-16 | Undo a close by reopening saved addresses, not with Chrome's `sessions` API | `sessions` would bring back page history, but it needs a new permission and lists at most 25 closed items. A batch can be bigger |
| 2026-12-16 | Keep parked tabs in their own saved list, not in the Read later list | Parked tabs expire and leave when restored. Read later items do neither, so tabs people saved before can't be deleted by the new expiry |
| 2026-12-16 | Parking doesn't change what **Undo close** brings back. Restoring undoes a park | One way back for each action. Sharing the undo would reopen tabs and leave them on the parked list too |
| 2026-12-16 | Copying saved and parked tabs to bookmarks is optional and off by default. Removing a tab from a list leaves its bookmark | Chrome can sync bookmarks to other devices, and a backup should outlast the list |
| 2026-12-16 | One rules engine, `checkTabs`, decides what is stale, duplicate, protected or over budget. `suggestTabs` uses it too. Its lists of tabs to act on never include a protected tab | One set of rules, so parking, sleeping and closing can't disagree about what is safe |
| 2026-12-16 | Ask the AI for groups, merges and read-later hints in separate requests | Tested on Gemini Nano with made-up tabs. Alone, the read-later request found 6 of 6 articles with no wrong picks, at 16 and at 40 tabs. One combined request came back in the wrong shape in 2 of 3 runs, and made 2 wrong picks in the third. Separate requests also mean one failure doesn't lose the rest |
| 2026-12-16 | For merges, ask the AI what each unclear URL param does, not if two tabs are the same page. Fixed rules decide the rest, and no clear answer means no merge | Asked directly, Gemini Nano called all 12 test pairs the same page, including different videos and searches. With the rules and the new question it merged 0 of 25 different pairs, and found 15 of 23 real ones |
| 2026-12-16 | Autopilot skips missed runs, and waits after Chrome starts, the computer wakes, or a pause ends | Tabs shouldn't vanish just as you sit down. Nothing is lost by parking them later |
| 2026-12-16 | If any setting Autopilot uses is damaged, it does nothing. Elsewhere a damaged number becomes the default | A default budget could park dozens of tabs the user chose to keep |
| 2026-12-16 | Save a run to the log before parking, and match its tabs by the time they were parked | Chrome can stop the service worker at any point. Undo can't reopen a page that was parked again later |
| 2026-12-16 | Show nudges as system notifications | They work with the popup closed and need no access to the pages you visit. The cost is the `notifications` permission |
| 2026-12-16 | Treat a damaged protected-sites list as unreadable, not as empty | Reading it as empty would let tabs on those sites be closed or parked |
| 2026-12-16 | Only group tabs that are in the same window, not pinned and not already in a group. Check again when you click **Accept** | Chrome would otherwise move tabs between windows, unpin them or take them out of your own groups |
| 2026-12-16 | Number eval tabs 1, 2, 3 in the case files, but give `suggestTabs` long ids like Chrome's | Real tab ids have about 10 digits, and evals should test what the app does with them |
| 2026-12-16 | Number tabs 1, 2, 3 in each prompt and turn the reply back into real tab ids (`numberTabs`) | On the same 5 eval cases, Gemini Nano averaged 60% when it saw long ids and 79% when it saw short numbers. Each was the same on every run. Larger models weren't compared |
| 2026-12-16 | The weekly recap covers the last full week, Monday to Sunday, and stays until dismissed | A week still in progress would show small numbers. The popup closes too easily for a message that shows only once |
| 2026-12-16 | Note a tab's id before parking closes it, and let the service worker finish the count | Parking the tab in view closes the popup, which stops its code before it can count |
| 2026-12-16 | Autopilot only sleeps tabs if the user ticks a separate box, off by default. A run parks first, then sleeps what is left. Changed since: sleeping is on for new users (2026-12-18) | People who turned it on before agreed to parking only. Sleeping a tab that is about to be parked is wasted work |
| 2026-12-16 | Sleeping has no undo button. Clicking the tab is the undo | The tab never left the tab bar. An undo button could only load the page again, and can't bring back lost text |
| 2026-12-16 | Check every tab ourselves right before `tabs.discard` | Tested in Chrome 158 and 159 with made-up pages. Contrary to its docs, Chrome also sleeps the tab in view. It sleeps pinned tabs and tabs set to `autoDiscardable: false`, and ignores a page's "Leave site?" question. `frozen` doesn't help: it only says a tab is suspended |
| 2026-12-16 | Follow a tab whose id changes, through `tabs.onReplaced` | Chrome 158 gives a tab a new id when it sleeps. Chrome 159 doesn't. Without this, undo, the parked list, the recap, the duplicate catch and AI suggestions would treat the tab as closed |
| 2026-12-16 | Keep snoozes and focus sets as fields on parked tabs, not in lists of their own. A focus is on for as long as any of its tabs are parked | One save parks the tab and records why, so the two can't disagree after a crash, a restart or a tab removed by hand |
| 2026-12-16 | A focus parks tabs in every window, but leaves the tab in view in each. Autopilot and the over-budget nudge wait until it ends | No window closes. The oldest tabs left may be the ones the user is focusing on |
| 2026-12-16 | Move a snoozed tab's return time 5 minutes on before opening it, then take it off the list | If Chrome stops half way, the tab is due again instead of lost. The page isn't opened again if it is already open |
| 2026-12-16 | With no Chrome window open, a snoozed tab waits for one. It doesn't open a window | On a Mac, Chrome keeps running without windows. One appearing by itself would interrupt |
| 2026-12-17 | Suggested groups in the popup are the tabs' topics, not a separate request | Scored on Gemini Nano with 7 made-up tab lists, each in 3 tab orders. Topics averaged 79% and took 21 seconds for all 7. The old request averaged 66% and took 74 seconds. Two of the lists were new, and topics gained most on those (72% against 42%). On the other five it was 82% against 75%. Tab order alone can move one list's score by 30 points or more |
| 2026-12-17 | Sort topics with one request held to a reply schema, with every list and text in it limited | Nano answered about 3 times faster than without. Asking it to pick from a fixed list of topics was slower and scored 75% over the same lists and orders. Only Nano is held to the schema. Other providers get the shape in the prompt, because they weren't tested with one |
| 2026-12-17 | Tier 2 compares words, and only settles clear matches with open topics | It costs nothing, but does little. With each tab of the 7 lists taken as new in turn, it placed 10 of 55, none wrongly. In the evals it placed none of the 11 tabs that had a topic. Grouping a whole window by words scored about 30%, so that isn't used |
| 2026-12-17 | No embeddings library for now | It could replace the word comparison (`compareTexts`). The smallest fit is Transformers.js with `all-MiniLM-L6-v2` (23 MB, English only), plus about 14 to 27 MB of WebAssembly. The extension is 2 MB today. Its quality on tabs isn't tested |
| 2026-12-17 | Run Gemini Nano straight from the service worker. No offscreen page | Tested in Chrome 158 with no extension page open. It sorts tabs after a cold start. Chrome stops the worker after 30 seconds without an extension API call, which cut off a long prompt. Calling one every 20 seconds let a 45 second prompt finish. The model must already be downloaded, because a download needs a click |
| 2026-12-17 | Give up on every Nano request after 60 seconds, and on other models after 5 minutes, and cancel it. A tab list is sent twice at most: once more if Nano gave no answer or any model's reply couldn't be read, never both | Some Nano requests never got an answer. The cause isn't known, though the laptop was low on power and sleeping during some of them. A new request worked in one test and stalled again in another, so it gets one more try only. Asking another model again after no answer can cost money |
| 2026-12-17 | Send the merge, topic and read-later requests one after the other, but start the next after 10 seconds if the last isn't done | One that stalls no longer stops the others from being sent. Tested with a local server that never answered. Nano answers one request at a time (50 made-up tabs took 48 seconds in turn and 45 at once), so a stalled one may still delay the others there, until its 60 seconds are up. Sending all at once would use up that limit while waiting |
| 2026-12-17 | Build around **sessions**: one piece of work with a name, a summary and its tabs. Saving and reopening are built (#39). The screen (#40) and summaries (#41) are not | Tabs pile up around tasks, so saving the task makes it safe to close the tabs. Parked tabs and focus sets will become sessions, so there is one place to look |
| 2026-12-17 | Offer to wrap up a session when you move on to another task. One offer at a time, and one click to accept. Not built yet (#43). Changed since: Autopilot will save unused groups without asking (2026-12-18) | The assistant should do the remembering, without nagging |
| 2026-12-17 | Read page text only on sites you have said are fine to read. Never in incognito tabs, protected sites or known private sites. Save the summary, not the text. Not built yet | You can't tell that a page is private without reading it, so the choice has to come first |
| 2026-12-17 | Add Cloudflare's Clef 2 as an optional sorter, with your own Cloudflare account. It sees titles and addresses, never page text. It replaces Jev (#31). Never built: replaced by Clef Flash on this computer, below | It gives a certainty score, so only unclear tabs need an LLM. Cloudflare says it doesn't keep or train on the data. Local versions can come later |
| 2026-12-17 | Note when a tab leaves view, and count it as used until then | Tested in Chrome 159: `lastAccessed` is when a tab came into view. It doesn't change while you read, or when you leave. A tab read for hours looked old the moment you left it, and could be parked or put to sleep |
| 2026-12-17 | Send a page that fits no topic up to five times in all, and only with a new page. This is an exception to sending each page once | Related pages mostly arrive one at a time, and alone none of them makes a topic. Nano's score for tabs opened one by one went from 0% to 53%. Two sends gave 32%, three 41%, and ten no more than five |
| 2026-12-17 | Move most of the popup to a full page, and ask the AI only there | The popup had grown to 11 sections, and it closes when you click elsewhere, which lost suggestions still loading. Asking in both would send tabs twice. The cost is that topics are only updated when the page loads |
| 2026-12-17 | Sort tabs into tasks with Clef Flash in Ollama, on this computer, through Ollama's decision endpoint (`/v1/systemone`). Gemini Nano stays a choice in Settings, but isn't the default. Replaces the Clef 2 row above. Built. Changed since: Gemini Nano stays the default text model (2026-12-26) | Clef picks from a list and says how sure it is. In a first test on made-up tabs it matched 6 of 6 to the right task, including "none of these", at about 0.3 seconds a question. It can't write text |
| 2026-12-17 | Names and summaries come from a text model through the Vercel AI SDK: a local server, OpenAI or Anthropic, and maybe xAI later. Names and session summaries are built | Clef only answers typed questions. The SDK keeps every text model the same to call |
| 2026-12-17 | Drop Work and Home areas (#42) | Tasks cover switching. A new tab that fits a task you left offers it back instead (#48) |
| 2026-12-17 | Sessions never expire. Loose parked tabs still can | Sessions are a history to go back to. Losing one breaks "make letting go feel safe" |
| 2026-12-17 | Offer to go back from a rabbit hole after 3 tabs in a row that don't follow on from the task or the last 3 tabs. Not built yet (#44) | Tested with Clef on two made-up trails. Judged against the task alone, a bug hunt that went deep got a false alarm. With the last 3 tabs, the drift got one offer at tab 7, and the bug hunt none |
| 2026-12-17 | Move parked focus sets, and parked tabs that share a topic, into sessions once. Snoozed tabs, tabs without a topic and new parks stay on the parked list. The Read later list stays separate | The user's choice (#39). Snoozed tabs open again by themselves from the parked list. Autopilot parks most tabs with a topic, and its parks should keep expiring and undoing as before |
| 2026-12-17 | A focus is a session that is on. Ending it leaves the session saved | One place to look. Before, ending a focus made its tabs expire again |
| 2026-12-17 | Call Clef through `fetch`, not the Vercel AI SDK. An exception to using the SDK for every model | The SDK doesn't cover Ollama's decision endpoint. Its settings accept only an address on this computer |
| 2026-12-17 | Clef puts a tab in a task when it is at least 0.5 sure. Below that, and for "none", the text model decides. If Clef fails, nothing is sorted by a model. Not yet tuned | A first guess. On 20 new tabs from the eval cases it was right every time, from 0.73 to 0.98 sure, so there is nothing yet to tune it against |
| 2026-12-17 | Prompts show each tab's site and path, never its params or fragment | They can hold reset tokens and share keys. Topic sorting already did this, but the read-later prompt sent whole addresses. Its quality with short addresses isn't tested on Gemini Nano yet |
| 2026-12-18 | Autopilot will be on by default for new users: group tabs by task, sleep them after 2 idle hours, then save and close a whole group unused for 2 days. Replaces Autopilot and sleeping as opt-in (2026-12-16). Parking single tabs that are old or over budget is the opt-in part. People who had the extension before get one offer (#59) | Tidying shouldn't need a decision each time. Grouping clears the clutter, sleeping frees the memory, and a saved session brings the work back |
| 2026-12-18 | Tabs sleep one by one, but a group is saved and closed as a whole. You choose the time, from minutes to days, and time away counts (#59) | One busy tab shouldn't keep the others in memory, but half a task is no use. After a weekend you start clean, and the sessions are there to reopen |
| 2026-12-18 | Keep a card for each task, saying what it covers. The text model writes the cards and Clef reads them. An open task and a saved session share one card. Built, except rewording (#56) | Nobody has to write rules, and Clef gets better without training. It can only choose from tasks that exist, so the text model has to start |
| 2026-12-18 | Don't group tabs because they share a site. The site is only a hint, while a card doesn't say what it covers | One site can cover any subject |
| 2026-12-18 | Ask now and then if a session is right, and use the answers as tests when a card or model changes. They stay on this computer. Asking is built (#57). Using them as tests is not (#58) | Made-up evals can't show if real tabs are sorted well. The answers hold real page titles |
| 2026-12-18 | Sort in the background too, not only when the full page loads. With a cloud model, only after a separate warning. Changes the 2026-12-17 row on the full page (#47) | Autopilot can't group tabs it hasn't sorted |
| 2026-12-18 | Use one word, **task**, for what tabs are sorted into, in the app and the code. Accepting a task still makes a Chrome tab group | "Topic", "task" and "suggested group" meant the same thing. Older rows here still say topic. Values saved under the old name are still read |
| 2026-12-26 | A run saves old groups first, then groups, parks, sleeps and collapses. It groups only tabs whose task is already known, without asking a model, so it still does when the AI isn't ready. #46 said to do nothing then | A group made in a run is never closed in that run, so you see it first. Runs stay quick, and background sorting finds the tasks |
| 2026-12-26 | A session keeps the name of its task, so saving that task again adds to it. It also keeps the id of its task card | Needed for "no second copy". The id stays when a card is deleted, so the card isn't made again from the session |
| 2026-12-26 | One consent covers background sorting and summaries, for one AI. Changing the AI asks again | Both send titles and addresses when nobody is looking. A yes to one provider isn't a yes to another |
| 2026-12-26 | Keep when each open page was last used on disk, and use it for tabs Chrome restores | Tested in Chrome 159: after a restart, restored tabs can look as if they were just used. Time away would never count |
| 2026-12-26 | Show sessions in a plain list under **Saved** now, before their full screen (#40) | Autopilot closes groups into sessions, so you must be able to find them |
| 2026-12-26 | Gemini Nano stays the default text model. Someone who sets up a local server uses that, with Nano as the stand-in while it isn't ready. Cloud is used only when picked. Nano scored lower than `qwen3.5:9b` on the first sort of a big window: 54% against 83% (see 2026-12-28) | Autopilot is on for new users, so it has to work without setup. The stand-in runs on this computer, so no tab goes anywhere new |
| 2026-12-26 | While Nano stands in, Clef isn't asked either | Clef runs in Ollama too. If it can't answer, sorting stops, so the stand-in would be no use |
| 2026-12-27 | Clef may read names the user typed. No other model may. Before, no model could | Clef only runs on this computer. Without this, renaming a card would hide it from Clef |
| 2026-12-27 | What a card covers is asked for in its own request, only when Clef is on | It can't make grouping worse, and it also works for tasks that have no card yet. Without Clef, nothing reads it |
| 2026-12-27 | Clef reads only a card's name, what it covers and "not this". It gets the sites only while "covers" is empty, and never the example titles. The 0.5 cut-off stays for now (#58) | Tested with the real Clef Flash on made-up tabs. With examples and sites it was about 0.5 sure of pages that did belong, and missed one. With the short card it was about 0.8 sure. Over the evals, 24 of about 60 picks were above the cut-off, the same as with names alone, and 19 with the whole card. New tabs in a sorted window score 100% each way. The other scores move too much between runs to show a gain |
| 2026-12-27 | One damaged card stops sorting, until the user deletes the saved tasks | Cards say which names are private. Going on without one could send its name to a cloud model |
| 2026-12-27 | Turn thinking off for local models in Ollama (`reasoning_effort: none`), but not on other servers | `qwen3.5:9b` took 9.8 s instead of 0.3 s for a tiny question, and never finished sorting 5 tabs. Other servers may refuse the setting |
| 2026-12-28 | With Clef on, start the first big sort from a sample of 20 tabs (#55) | Scored on 4 made-up windows of 25 to 54 tabs, in the 3 tab orders not used to write the prompt, so 12 runs each way. Gemini Nano went from 46% to 54%, and `qwen3.5:9b` from 79% to 83%. It takes about twice as long: 16 s against 8 s with Nano, 19 s against 11 s with qwen. Not every window gained: with qwen the 54 home tabs fell from 75% to 74%. The 43 work tabs fell from 76% to 72% with qwen, and from 54% to 47% with Nano, where one of the 3 sample runs failed and counts as 0% |
| 2026-12-28 | Don't tell the text model the names from the sample when it gets the leftovers | Given them, `qwen3.5:9b` named almost no new tasks, and scored 62% against 85% for sorting everything. Without them it scored 80%, and 94% once the prompt also said that the sample is only part of the tabs. All on one tab order |
| 2026-12-28 | Keep the user's answers in their own list, not with the saved tasks | A name in the saved tasks counts as one a model gave, so it could be sent to a cloud model. Kept apart, answers can go before everything else, and be deleted alone |
| 2026-12-28 | Tell Clef one page the user moved to a task, as "Also pages such as …". The text model gets no answers | Tested with the real Clef Flash on made-up tabs. The next similar tab went to the right task 5 of 5 times, against 4 of 5 without. A second page on one card took it from 0.89 to 0.52 sure of another page that did belong. Answers must stay on this computer, and the text model may not |
| 2026-12-28 | Notice moves by comparing each tab's group with where it was 2 seconds after the last change, and note our own moves before making them | Chrome's events don't say who moved a tab, and a drag can pass through other groups. Noting it first means a stopped service worker can't turn our move into the user's |
| 2026-12-28 | Ask on the full page only, not with a notification | Answering needs a list of tabs. A nudge every day would be a distraction, and could name pages on a lock screen |
| 2026-12-28 | Parked tabs never expire unless the user picks a time. This replaces the 30 days, and "loose parked tabs still can" from 2026-12-17 | The user's choice: a closed tab should always leave a link to go back to. The list grows, but it is grouped by task and can be searched. A time someone already picked is kept |

## Development

Built with [WXT](https://wxt.dev), React 19 and TypeScript. Uses [Bun](https://bun.sh) as the package manager.

### Setup

```bash
bun install
```

The extension package's `postinstall` runs `wxt prepare`, which generates `apps/extension/.wxt/` types.

### Run in dev mode

```bash
bun run dev
```

WXT opens a Chrome window with the extension loaded and reloads it when you save files. Click the extension icon to open the popup.

### Load the extension by hand

Use this to try a build in your normal Chrome profile.

1. `bun run build`
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick `apps/extension/.output/chrome-mv3`.

### Use a local model

1. Start your server. In LM Studio, turn it on in the Developer tab or run `lms server start`.
2. In the popup, click **Settings**, then **Local server**.
3. Enter the address and click **Connect**. Chrome asks for access to that address only.
4. Choose a model and click **Save**.

| Server | Usual address | Extra setup |
|---|---|---|
| Ollama | `http://localhost:11434/v1` | Allow the extension with `OLLAMA_ORIGINS` (below) |
| LM Studio | `http://localhost:1234/v1` | None |

Ollama refuses prompts from extensions until you allow them. The settings page shows your extension's exact address. On a Mac, run this, then quit and reopen Ollama:

```bash
launchctl setenv OLLAMA_ORIGINS "chrome-extension://<your extension id>"
```

For Windows and Linux, see [Ollama's guide](https://docs.ollama.com/faq#how-do-i-configure-ollama-server).

### Sort tabs with Clef Flash

Clef Flash is a decision model: it can't write text, but it quickly picks the task a new tab belongs to, and says how sure it is. It runs in Ollama on this computer, beside the AI you chose above, which still names new tasks.

1. Run `ollama pull clef-flash`, and allow the extension with `OLLAMA_ORIGINS` as above.
2. In **Settings**, under **Sorting tabs into tasks**, click **Connect to Ollama**, choose `clef-flash` and click **Turn on**. It asks one small question first, and says what to fix if that fails.

Each new page is offered up to 25 [task cards](#task-cards), open tasks first, plus "none of these". A page it is sure about joins that task straight away. Pages it is unsure about, or that start a new task, go to the AI above. If Ollama or the model isn't there, nothing is sorted, and the full page says what to fix.

### Use a cloud model

1. Create a key at [OpenAI](https://platform.openai.com/api-keys) or [Anthropic](https://platform.claude.com/keys/api-keys). Your account there pays for each request.
2. In the popup, click **Settings**, then **OpenAI** or **Anthropic**.
3. Paste the key, choose a model and tick the box to accept the warning.
4. Click **Save**. Chrome asks for access to that provider only.

Anthropic blocks browser requests for some organisations, for example those with zero data retention. Use a key from another organisation if you see that message.

### Test and typecheck

```bash
bun run test      # Vitest, runs once
bun run compile   # TypeScript check, no output files
bun run lint      # oxlint, finds likely bugs
bun run format    # oxfmt, formats the code
bun run eval      # score a real model on made-up tab lists (see below)
```

Tests cover pure logic in `packages/suggestions` (for example the tab rules, tab age, close suggestions, tasks, and groups, merges and read-later hints from a fake model), `packages/ai` (saved settings, server addresses, local server status, cloud status, prompts and errors, and the decision model's requests, answers and errors), `apps/extension/read-later` (the saved list, exports, bookmarks and the bookmark copy setting), `apps/extension/park-list` (the parked list, parking, restoring, expiry and snoozing), `apps/extension/sessions` (the saved sessions, search, saving and reopening one, and the move from the parked list), `apps/extension/focus-mode` (what a focus sets aside, and ending it), `apps/extension/tab-cleanup` (the saved tab age setting, the last close and undo), `apps/extension/tab-budget` (the saved budget and protected sites, the badge, and when nudges show, and leaving out the extension's own pages), `apps/extension/tab-groups` (the saved tasks, and when to sort in the background), `apps/extension/task-cards` (the saved cards, editing one, and linking sessions), `apps/extension/task-answers` (the saved answers, tabs moved by hand, and when to ask), `apps/extension/autopilot` (the timer, pausing, what a run groups, saves, parks or puts to sleep, the first run, the offer, summaries, its settings, the log and undo), `apps/extension/weekly-recap` (the weekly counts, when a recap shows, and its wording) and `apps/extension/ai-provider` (the saved provider, and consent for background use). They use a fake model, server, store, tabs API and bookmarks API. Only `bun run eval` calls a real model. The popup and the full page are checked by hand in a real browser.

### Score the AI with evals

Evals send made-up tab lists to a real model, through the same calls the app uses, and score the result. Each kind of case gets its own average.

| Kind | What it tests |
|---|---|
| `groups` | Asking for groups in one request with `suggestTabs`. The popup did this before tasks. Kept to compare with |
| `tasks` | Sorting the same tabs into tasks with `sortTasks`, as the full page does |
| `new tabs, tier 2 alone` | New tabs in a window that is already sorted, matched by words only |
| `new tabs, tier 2 and AI` | The same, with the AI for tabs that match nothing clearly |
| `tasks, one tab at a time` | The same tabs opened one by one, sorting after each. Scores the groups at the end |
| `first pile, all to the AI` | A big window that was never sorted. The AI sorts every tab. Only with `--cases first-pile` |
| `first pile, from a sample` | The same windows. The AI names tasks from 20 of the tabs, and the decision model files the rest |

The **scenarios** are the situations in [When tabs pile up](#when-tabs-pile-up). They get their own averages, so adding one doesn't change the others. Some test features that aren't built yet. Those are listed as waiting, with their issue number, and aren't scored.

| Scenario | What a good result is | Runs today |
|---|---|---|
| Research | The pages of one question together, even when opened one at a time | Yes |
| Work and home | Separate tasks for work and home tabs | Yes |
| Rabbit holes | One offer to go back, after the drift starts and before it's too late to help | Waiting |
| Private pages | "Never", "ask" or "fine to read". Getting one private page wrong scores 0% | Waiting |

```bash
bun run eval                                                # Gemini Nano, in Chrome
bun run eval --cases scenarios                              # only the scenarios
bun run eval --provider local-server --model qwen3.5:9b     # Ollama, without Chrome
bun run eval --provider local-server --model <name> --url http://localhost:1234/v1   # LM Studio
bun run eval --provider local-server --model qwen3.5:9b --cases tasks --decide clef-flash   # with Clef too
bun run eval --provider local-server --model qwen3.5:9b --cases tasks --decide clef-flash --cards full   # Clef reads full cards
bun run eval --cases first-pile --decide clef-flash --orders 4   # compare two ways to do the first sort
bun run eval --provider openai --model gpt-6-luna           # needs OPENAI_API_KEY
bun run eval --provider anthropic --model claude-haiku-5-5  # needs ANTHROPIC_API_KEY
```

`--cases tasks` runs only the cases that sort tabs into tasks, which is all a decision model changes. `--decide` sorts with a decision model in Ollama as well, and lists each of its answers with how sure it was. Add `--cut-off 0.7` to try another level of sureness than the app's. `--orders 4` runs each case in 4 tab orders, the same ones every time, because the order alone can move a score by 30 points. `--cards full` gives it task cards, as the app does. Without it, it gets only task names, so the two can be compared.

Leave out `--model` to see the choices. For a cloud provider, those are only the models the app offers. The first Nano run downloads the model into `packages/evals/.chrome-profile` and can take several minutes. Later runs reuse that copy.

**Cloud runs** use credit on your account and send the made-up tab lists to that provider. The script says which provider and model it's about to use. It takes your key only from the environment variable, never from the command line. To set it for this terminal without it showing or being saved in your shell history:

```bash
read -rs OPENAI_API_KEY && export OPENAI_API_KEY    # paste the key, then press Enter
```

**The score** for `groups`, `tasks` and `tasks, one tab at a time` is the share of tabs correctly put together, times the share of checks for keeping tabs apart that passed. Suggesting one big group, or no groups, scores 0%. Misses are listed under each case. For new tabs, it is the share that got the right task, or rightly got none. The command only fails if a case gets no usable answer.

**To add a case:**

1. Copy a file in `packages/evals/cases/` and change the tabs. Make them up: this repo is public. Number them 1, 2, 3. The script turns the numbers into long ids like Chrome's before it calls `suggestTabs`.
2. Fill in `expect` with only what clearly matters. Tabs you don't mention aren't scored. Every case needs `together`, and `apart` or `ungrouped`.
3. Add it to `groupCases` in `packages/evals/cases/index.ts`. It is then run as both `groups` and `tasks`. Add a scenario to `scenarioCases`, or to `waitingCases` if its feature isn't built.

| `expect` field | Meaning |
|---|---|
| `together: [[1, 3]]` | These tabs must share a group. Part marks if only some do |
| `apart: [[1, 2]]` | No two of these tabs may share a group |
| `ungrouped: [5]` | These tabs must not be in any group |

### Git hooks

`bun install` turns these on. They live in `.githooks/`.

| When | What happens |
|---|---|
| Commit | Formats the files you're committing. Skips a file if only part of it is staged |
| Push | Runs lint and type checks, and stops the push if either fails |

### Build for production

```bash
bun run build     # unpacked extension in apps/extension/.output/chrome-mv3
bun run zip       # store-ready zip in apps/extension/.output/
```

Upload the zip to the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole).

Firefox builds exist as `build:firefox`, `dev:firefox` and `zip:firefox`. They are not a target yet, because the AI features rely on Chrome's Prompt API.

### Scripts

| Script | What it does |
|---|---|
| `dev` | Dev server with hot reload, opens Chrome |
| `build` | Production build to `apps/extension/.output/chrome-mv3` |
| `zip` | Production build plus a zip for the store |
| `test` | Run Vitest once, against the suggestions, ai and extension packages |
| `compile` | `tsc --noEmit` in each workspace |
| `lint` | Find likely bugs with oxlint. Rules are in `.oxlintrc.json` |
| `format` | Format the code with oxfmt. Markdown is left alone. `format:check` only reports |
| `eval` | Score a model on `packages/evals/cases`. Builds the extension first if the model is Gemini Nano |

### Project layout

| Path | Purpose |
|---|---|
| `apps/extension/entrypoints/popup/` | Popup with quick actions |
| `apps/extension/entrypoints/overview/` | Full page: tidy up, all tabs, saved pages and Autopilot |
| `apps/extension/entrypoints/options/` | Settings page |
| `apps/extension/open-tabs/` | Shared: reading the open tabs, when each was last in view (also across restarts), and noticing changes to them |
| `apps/extension/saved-values/` | Shared: keeping a value in Chrome's storage, with a fake for tests |
| `apps/extension/messages/` | Shared: wording for errors, times and tab counts |
| `apps/extension/ai-provider/` | Choosing an AI provider: form, privacy warning, saved choice, consent for background use, and server access |
| `apps/extension/read-later/` | Read-later list: saving, the AI's hints, storage, exporters, bookmarks, the bookmark copy setting and its popup panel |
| `apps/extension/park-list/` | Parked tabs: parking, restoring, search, expiry, snoozing, and the settings for parked and saved tabs |
| `apps/extension/sessions/` | Sessions: the saved list, search, saving open tabs as one, reopening it, the list on the full page, and the one-time move from the parked list |
| `apps/extension/focus-mode/` | Focus mode: choosing a tab group, saving everything else as a session, and bringing it back, with its popup panel |
| `apps/extension/tab-groups/` | Asking the AI for all its suggestions, sorting tabs into tasks (also in the background), the saved tasks, and the suggested tasks with accept and reject |
| `apps/extension/task-cards/` | A card for each task: saving, editing and deleting them, linking them to sessions, and the list on the full page |
| `apps/extension/task-answers/` | What you said about where tabs belong: the daily question, noticing tabs you move between groups, and the saved answers with their setting |
| `apps/extension/tab-cleanup/` | Closing tabs: the tab age setting, closing all suggested tabs after a confirm step, merging near-duplicates, undo, and following tabs whose id changes |
| `apps/extension/tab-budget/` | Tab budget, protected sites, the icon badge and nudges, with their settings form |
| `apps/extension/ai-status/` | Setup message shown when the AI model isn't ready |
| `apps/extension/entrypoints/model-bridge/` | Page the eval script uses to call Gemini Nano |
| `apps/extension/autopilot/` | Autopilot: the timer, pause, its steps (group, sleep, save, park), the first run and the offer, the activity log and undo, with its panel and settings. Also sleeping idle tabs by hand. In folders by job: `groups/`, `sleep/`, `settings/`, `start/` (turning on and the first run) and `log/` (with undo) |
| `apps/extension/weekly-recap/` | Weekly recap: counting parked, restored and slept tabs and the peak, with its popup panel and setting |
| `apps/extension/entrypoints/background.ts` | Background service worker |
| `packages/suggestions/` | Pure logic behind `checkTabs` (the rules: budget, age, duplicates, protected tabs) and `suggestTabs`: close suggestions, the same-page check, prompts, reading replies, scoring. Also `sortTasks`, which sorts tabs into tasks |
| `packages/ai/` | Turns model settings into the `Ai` function that `suggestTabs` uses, through the Vercel AI SDK. Also reports if the model is ready. Supports Gemini Nano, local servers, OpenAI and Anthropic. `createDecide` asks a decision model in Ollama typed questions. `compareTexts` says how alike texts are, without a model |
| `packages/evals/` | Made-up tab lists, and the script that scores a real model on them |
| `.githooks/` | Format on commit, lint and type check on push |
| `apps/extension/wxt.config.ts` | WXT config and manifest permissions |

### Permissions

| Permission | Why | When |
|---|---|---|
| `tabs` | Read tab titles, URLs and last-accessed time. Putting tabs to sleep needs no permission of its own | Now |
| `tabGroups` | Create Chrome tab groups | Now |
| `storage` | Keep the read-later list, your sessions, your decision model choice, your parked tabs and their settings, your AI provider choice and its API key, your tab age setting, your tab and task budget and protected sites, the tasks of pages you had open, your answers about tasks and when you were last asked, when the over-budget nudge may show again, the addresses of open tabs and when each was last used, Autopilot's state, steps and activity log, your consent to use an AI in the background, your sleep settings, and the weekly recap's numbers. Until you quit Chrome, also the last closed tabs, the ids of tabs being parked, when you left each tab, which tabs Autopilot grouped, which tab group each tab was in, and pages you dismissed an "already open" nudge for | Now |
| `bookmarks` | Save the list to a "Read later" folder, and copy saved and parked tabs there if you turn that on | Now |
| `notifications` | Show nudges, and say what Autopilot's first run did | Now |
| `alarms` | Run Autopilot on a timer, sort new tabs, end a pause on time, and open snoozed tabs | Now |
| Access to one server address (optional) | Send prompts to the server or cloud provider you pick. Access to other addresses is given up when you save | When you click **Connect** for a local server, or **Save** for a cloud provider |
