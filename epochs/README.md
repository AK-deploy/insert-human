# First filings

`history-<netuid>.json` is the validator's memory for one subnet: for every exact file (by sha256), the first block at which it was filed and the hotkey that filed it. The chain keeps only a hotkey's latest filing, so this memory is what makes "filed first" and "had never seen it" hold from one epoch to the next. It is also inside every published epoch file.

A run that scores the repository's own files, with no subnet, keeps no memory here: its block numbers mean nothing on a chain. (On 1 January 2027 such a memory leaked into the first on-chain epoch and marked every real filing a copy of a test one. The weights it sent were right, all burned, because nobody had played; the page was wrong for one epoch.)
