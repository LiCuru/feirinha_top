# Keep the machine awake (Linux / systemd)

Runbook for stopping the dev machine from suspending/hibernating — e.g. so a
Claude Code **remote-control** session keeps running while you steer it from your
phone. Tested context: Kali (Debian-based, systemd).

> If commands sent from mobile stop running, the host is usually **suspending on
> idle / lid-close**, not hibernating. Reach for Option C first (least invasive),
> or Option B for a permanent change.

All `sudo` commands run on the host (or prefix with `!` in a Claude Code prompt).

---

## Diagnose first — was it suspend or hibernate?

```bash
journalctl -b -1 -e        # last boot's log: look for "Suspending", "Hibernating",
                           # or "Reached target Sleep"
systemctl list-unit-files | grep -E 'sleep|suspend|hibernate'
```

---

## Option A — disable hibernate only

```bash
sudo systemctl mask hibernate.target hybrid-sleep.target suspend-then-hibernate.target
```
Note: this does **not** stop plain suspend/sleep. If the machine is *suspending*,
use Option B.

## Option B — stop all sleep (permanent)

```bash
# 1) make every sleep state unreachable
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target suspend-then-hibernate.target

# 2) stop logind sleeping on idle / lid-close
sudo sed -i \
  -e 's/^#\?HandleLidSwitch=.*/HandleLidSwitch=ignore/' \
  -e 's/^#\?HandleLidSwitchExternalPower=.*/HandleLidSwitchExternalPower=ignore/' \
  -e 's/^#\?IdleAction=.*/IdleAction=ignore/' \
  /etc/systemd/logind.conf
sudo systemctl restart systemd-logind
```

Also set the desktop's **Power Settings → blank/suspend when inactive → Never**
(the DE can suspend independently of systemd). GNOME via CLI:
```bash
gsettings set org.gnome.settings-daemon.plugins.power sleep-inactive-ac-type 'nothing'
gsettings set org.gnome.settings-daemon.plugins.power sleep-inactive-battery-type 'nothing'
```

## Option C — keep awake only while a session runs (recommended)

No permanent change; normal power saving resumes when the process exits.
```bash
# run a command with sleep held off:
systemd-inhibit --what=sleep:idle --why="Claude Code session" claude

# or hold a terminal awake:
systemd-inhibit --what=sleep:idle --why="dev session" sleep infinity
```

---

## Verify

```bash
systemctl status sleep.target            # → 'masked' (Option A/B)
systemd-inhibit --list                   # → active inhibitors (Option C)
```

## Revert

```bash
sudo systemctl unmask sleep.target suspend.target hibernate.target hybrid-sleep.target suspend-then-hibernate.target
# then restore the HandleLidSwitch/IdleAction lines in /etc/systemd/logind.conf and:
sudo systemctl restart systemd-logind
```

---

## Security note

Hibernation/suspend are **power management, not security**. They don't defend
against reverse shells (a compromise with persistence just reconnects on resume),
and the hibernation image is a full RAM dump — keep the disk encrypted (LUKS).
Real reverse-shell defenses are egress allow-listing, least privilege, EDR, and
removing persistence.
