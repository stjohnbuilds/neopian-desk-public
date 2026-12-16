# History

## 16 December 2026 — beta.6 published

Published v1.0.0-beta.6 as a pre-release with SHA256
069fb1223d4caa6ac5768148e7b7c0ccf1b4e5aff8c17bcbc6263d3845124054. The unpacked installer
held nothing private. Replaced the single Drive installer, pointed README and the
download check at it, and public-download run 49898741927 passed.

## 16 December 2026 — collection pages check prices with ItemDB

The Trophy collection pages used only the built-in price list from September and never
asked ItemDB. They now check the items on screen with ItemDB, show fresh prices with
their check date, say No price yet for items ItemDB has not priced, and mark any other
figure Old price with its date and the reason; totals say how many prices are old.
Version set to 1.0.0-beta.6. Checks, build and desktop journeys passed on macOS, and a
live run fetched current prices for every stamp on screen. Windows run 49894144877
built, installed and reinstalled it with every check passing; the unpacked installer
held nothing private. Not yet published.

## 16 December 2026 — beta.5 published

Published v1.0.0-beta.5 as a pre-release with SHA256
14f009e8ec8a1aae8cf30846cf7d2fba310c7689f7c6fa87a5976e5437eaa3d6. The unpacked installer
held nothing private. Replaced the single Drive installer, pointed README and the
download check at it and updated the Drive source mirror. The first public-download
run failed only because a screen-change save landed after the test's snapshot; the
check now waits for saving to settle, and run 49882576408 then passed.

## 16 December 2026 — price tags show only recent prices

Price tags showed the built-in list's September prices as if current; one stamp read
93,000 NP while ItemDB had 3,800 NP. Tags now show only prices Desk checked with
ItemDB in the last two days, and Jump to expensive finds uses only those. Older items
keep their names so they are still recognised and checked, and Desk drops prices that
pass two days while it stays open. Version set to 1.0.0-beta.5. Type check, 69 checks
and desktop journeys passed on macOS; Windows run 49877673305 on branch beta-5-prices
built, installed and reinstalled it with every check passing. Not yet published.

## 16 December 2026 — prices renew the ItemDB visit by themselves

Items outside the built-in price list (dated 10 September) showed no price and Shop
Helper said Connect, because ItemDB answers only after a recent visit to its site and
Desk never renewed that visit; its connect button sat inside the help popup. Desk now
renews the visit in a hidden window, at most once every ten minutes, and asks again;
the visible window opens only if that fails, and the button now sits in the Shop Helper
row. A live check from a fresh profile returned current prices with no clicks. Type
check, 68 checks and desktop journeys passed on macOS; Windows was not run.

## 2 November 2026 — beta.4 published

Beta.4 gives the Quest Log card a link for every daily quest and gives Trudy's Surprise
its own card again. Windows run 41410956343 passed every check and packaged it; the
unpacked installer held nothing private. Published as a pre-release with SHA256
85d77762d061b71858bafb7ab4b401dedcc90b3959ff5df1acef50e6a34c2f7a, replaced the single
Drive installer and pointed README and the download check at it. Public-download run
41579298105 installed, exercised and reinstalled it with saved data kept. The VirusTotal
result is not recorded yet.

## 31 October 2026 — beta.3 virus scan

VirusTotal fetched the published beta.3 installer from its download link and scanned it
twice. No engine flagged it either time (0 of 63, then 0 of 58), Microsoft included. Seven
engines, among them Avast, AVG, BitDefender and Kaspersky, timed out on the large file both
times and gave no answer. README and the release notes now show the result with its link.

## 31 October 2026 — beta.3 published

Beta.3 carries the Quest Log tick boxes, Trudy's Surprise inside the Quest Log card and
the quick links fix. Windows run 41252588636 passed every check and packaged it; the
unpacked installer held nothing private. Published as a pre-release with SHA256
12fd85db5d066ebc5815968dd9f0420f72585a0c94e3821d5446df4c29a61df7, replaced the single
Drive installer and pointed README and the download check at it. Public-download run
41253693319 installed, exercised and reinstalled it with saved data kept.

## 31 October 2026 — Quest Log tick boxes

The Quest Log card's Open all (fourteen pages) is gone. Open Quest Log + Trudy opens those
two pages and shows the twelve quest shortcuts as tick boxes; Open ticked opens only the
ticked ones. Daily page messages now say the pages open in your browser. Type check, all
67 checks and a browser preview passed. Not yet run on Windows.

## 31 October 2026 — Trudy's Surprise joins the Quest Log card

Trudy's Surprise now shows inside the Quest Log card and opens with its Open all button;
its separate card is gone. Checks and a browser preview passed. Not yet in the installed
app or a Windows download.

## 31 October 2026 — beta.2 download rechecked

The Drive installer matched GitHub's published fingerprint. Unpacked, it held none of the
private edition's account name, pet names, owner name or email, saved-data files or
secret-key shapes. Fresh Windows run 41239390130 downloaded, installed, exercised and
reinstalled it with saved data kept. No antivirus result exists: VirusTotal has no record
of the file. Security prompts on a home Windows computer remain untested.

## 30 October 2026 — quick links keep a lone shortcut visible

The top bar no longer hides a single leftover shortcut behind the More quick links
button; the shortcut shows in that space instead. Two or more leftovers still go in
the menu. Checked in a browser preview at narrow and wide widths. Not yet built,
released or checked on Windows.

## 17 October 2026 — built-in scripts start off

Added shared on/off switches under App scripts for Shop Helper, jump-to-find,
browser connection and automatic training timers. Removed the top-bar price action.
Native startup ignores earlier enabled settings and resets only the training switch;
saved timers, records and pairing keys remain. Copying a key no longer starts the
connection, and turning the overlay off cannot launch an ItemDB connection window.
Stopped helpers ignore late output and pending deliveries. Backup restore retains
the current session's training switch. Tampermonkey installations remain separate.
Local type check, 66 checks and desktop journeys completed. Windows run 39080868306
then completed native checks, installed switch journeys and reinstall with records
and a training timer retained. Beta.2 replaced the single installer in Drive; its
checksum matches the tested artifact. Public/private feature differences are in README.
Drive website sharing remains unverified because a saved browser permission blocks
access; the local Drive folder remains writable and was updated.
Public-download run 39081153137 then verified the exact beta.2 release checksum,
fresh local saves, script controls, backup/restore, reopening and reinstall. The
installed app reported its own Windows AppData folder and retained the whole saved
state. Published the final evidence, mirrored source to Drive and removed temporary
local builds and duplicate installer downloads. The plan remains open for review.

## 16 October 2026 — published installer and local saving checked

Extended the existing desktop journey to run against the actual public Windows
installer. Public-download run 38999060355 verified the SHA256, opened an empty
profile, exercised personal saves across every main area, rejected an invalid
backup, reopened and compared the saved file after reinstall. The real userData
path was the test Windows user's AppData/Roaming/Neopian Desk. Native dialog paths
and avatar source were fixtures; disk writes and installed processes were real.
Clarified automatic local saving, explicit Save buttons, optional backups and
unsigned-app restrictions in README. The installer and runtime remain unchanged.
Consumer Windows prompts and live signed-in gameplay remain unverified. Final run
38999489076 repeated the public download, installed journeys and entire saved-state
comparison after reinstall. Settled normal/narrow Windows screenshots were inspected.
The intermediate screenshot/navigation assertions were corrected in the test harness
without changing app behaviour. Published the verification and mirrored current
source and proof images in Drive; removed temporary local builds and test profiles.

## 17 October 2026 — new-player avatar checklist

Confirmed the existing paste/review/import/manual-check flow with an empty isolated
desktop profile, normal/narrow layouts, keyboard controls and actual reopening.
Added six synthetic avatar regression cases; 62 checks and the type check completed
without reported failures. Added Windows copy/paste and Show collected instructions
to README, including the separate manual account total. Runtime and beta.1 installer
remain unchanged. No fresh signed-in account source or SunnyNeo login was tested.

## 16 October 2026

Started a clean public source workspace from the current reviewed feature modules.
Removed private startup snapshots and page designs. Account generalisation, Windows
integrations, verification and distribution remain in progress. Nothing published.

## 16 October 2026 — public desktop foundation

Added empty account defaults, generic page editors, paired browser observations,
Windows desktop storage and recovery, configurable buy targets and native overlay
source. Fourteen storage/domain checks and macOS desktop journeys ran. Windows
installer and native accessibility checks remain pending in the Windows workflow.

## 17 October 2026 — public Windows verification

Published reviewed source with fresh history. Added ordinary item-list editing and
account-bound sales capture. Retained newer event/training observations when restoring
older backups. Fifty-six Node checks and desktop journeys completed without a reported
failure. The first Windows run exercised the native overlay and fresh installed app;
a harness error interrupted the reinstall check and was repaired for the next run.

## 17 October 2026 — installed package checked

Windows run 38997112568 completed packaging and both installed-app checks. Saved
account and daily selections survived reinstall; native helper startup produced
observations with the full catalogue. Inspected Windows wide/narrow and installed
screenshots. Package privacy scan found no matched private identifiers or saved
records. Live ItemDB data was returned after a normal connection-page visit in an
isolated macOS session. The release remains a beta without real-account Windows
gameplay or actual toast-delivery verification.

## 17 October 2026 — public beta released

Published v1.0.0-beta.1 with the Windows installer and SHA256 checksum. Unauthenticated
asset access and the published digest were verified. The release differs from the
checked runtime commit only in README, TODO and LOG. Filed the source mirror and
single current installer in Drive; removed temporary packages, test builds and
obsolete workflow package artifacts. The plan remains open for review.
