## What a prefix does to a 32-bit number

An IPv4 address is four octets, 32 bits in total, and the prefix is the number of leading bits that belong to the network. The page turns the dotted quad into one unsigned integer, builds a mask with that many leading 1-bits, then computes the network address with a bitwise AND and the broadcast address by setting every host bit to 1. Enter 192.168.1.37/24 and the binary row shows the result: `11000000 10101000 00000001 00000000`, which is 192.168.1.0. The host octet (37) is masked away, which is why typing a host address does not produce an error — it returns the block that already contains that host. The wildcard mask is the complement, 0.0.0.255 for a /24.

Two implementation details matter at the extremes. Counts are computed as powers rather than 32-bit shifts, so 0.0.0.0/0 reports 4,294,967,296 total addresses and 4,294,967,294 usable ones instead of wrapping around a signed 32-bit integer. And addresses are kept unsigned at every step, because a value like 192.168.1.0 would be negative in signed 32-bit arithmetic. Those are the measured values in the output: at /0 the total, 4,294,967,296, is twice the 2^31 limit of a signed 32-bit counter.

## A prefix table worth memorising

| Prefix | Subnet mask | Addresses | Usable hosts |
|---|---|---|---|
| /16 | 255.255.0.0 | 65,536 | 65,534 |
| /20 | 255.255.240.0 | 4,096 | 4,094 |
| /22 | 255.255.252.0 | 1,024 | 1,022 |
| /24 | 255.255.255.0 | 256 | 254 |
| /25 | 255.255.255.128 | 128 | 126 |
| /26 | 255.255.255.192 | 64 | 62 |
| /27 | 255.255.255.224 | 32 | 30 |
| /28 | 255.255.255.240 | 16 | 14 |
| /29 | 255.255.255.248 | 8 | 6 |
| /30 | 255.255.255.252 | 4 | 2 |
| /31 | 255.255.255.254 | 2 | 2 |
| /32 | 255.255.255.255 | 1 | 1 |

The host formula is 2 raised to the host bits minus 2: /26 leaves 6 host bits, so 64 minus the network and broadcast addresses is 62. Sizing a network is then a smallest-fit search: 50 hosts needs a /26, 25 needs a /27, 12 needs a /28, 6 needs a /29. If a request asks for 30 hosts you land on a /27; if it asks for 31 you have to jump to a /26, because a /27 holds only 30 usable addresses. The last two rows are the exceptions: /31 is the RFC 3021 point-to-point form with both addresses usable, and a /32 is a single host route such as a loopback or a host entry.

## Masks that fall inside an octet

A /24 mask is intuitive because its boundary sits on an octet. All the other prefixes are where hand conversion goes wrong. A host count of h bits gives the last partly-filled octet as 256 minus 2^h: six host bits (/26) gives 256 - 64 = 192, and a /22 leaves ten host bits, so the third octet is 256 - 4 = 252. That produces the masks below.

- /12 is 255.240.0.0 and /20 is 255.255.240.0 — both contain 240, but in different octets.
- /22 is 255.255.252.0 while /23 is 255.255.254.0. Writing 255.255.252.0 for a /23 silently describes a /22 and allocates 1,024 addresses rather than 512.
- /27 is 255.255.255.224, not .240; .240 is /28.
- /29 is .248 and /30 is .252, the two masks that show up in point-to-point tables.

If a form asks for a mask in hex or binary — 0xFFFFFC00 for /22, 0xFFFFFFC0 for /26 — convert the mask as a number and count the 1-bits; the bit count is the prefix.

## Splitting a /24 into four /26s

Borrowing two host bits from a /24 gives prefix 26 and 2^2 = 4 equal subnets of 64 addresses each. Every block boundary falls on a multiple of 64 in the last octet.

| Subnet | Network | First usable | Last usable | Broadcast |
|---|---|---|---|---|
| 1 | 192.168.1.0/26 | 192.168.1.1 | 192.168.1.62 | 192.168.1.63 |
| 2 | 192.168.1.64/26 | 192.168.1.65 | 192.168.1.126 | 192.168.1.127 |
| 3 | 192.168.1.128/26 | 192.168.1.129 | 192.168.1.190 | 192.168.1.191 |
| 4 | 192.168.1.192/26 | 192.168.1.193 | 192.168.1.254 | 192.168.1.255 |

The alignment rule is the one people skip: a /26 must start at a multiple of 64. Typing 192.168.1.32/26 into the calculator returns network 192.168.1.0/26, broadcast 192.168.1.63 and hosts 192.168.1.1 to 192.168.1.62 — it is a host inside the first /26, not a new subnet. The next usable boundary after 192.168.1.0/26 is 192.168.1.64/26, which is one past the broadcast address of its predecessor. When a split looks off by one block, add the block size to the previous network address and compare.

## Supernets: merging blocks without wasting space

Turning two /25s back into one /24 works only when they are adjacent and correctly aligned: 192.168.1.0/25 covers .0 to .127 and 192.168.1.128/25 covers .128 to .255, so together they are exactly 192.168.1.0/24. Take instead 192.168.1.0/25 and 192.168.2.0/25 and the answer is less obvious. A /23 block runs either 192.168.0.0–192.168.1.255 or 192.168.2.0–192.168.3.255, so the two halves sit in different /23s and no /23 contains both. The smallest covering block is 192.168.0.0/22, which spans 192.168.0.0–192.168.3.255 and 1,024 addresses — roughly 768 of them are not in either original block.

This calculator evaluates the single block you type. It does not list subnets of a block, aggregate blocks, or check whether two blocks overlap; those are answered by comparing first and last addresses as above. To confirm a hand-written supernet, type the candidate network address and prefix back into the tool and check that its range contains every block you meant to cover.

## Special-use ranges that look public

Many of the blocks that cause routing surprises are neither 10/8 nor 192.168/16, and their size is easy to misjudge.

| Block | Range | Addresses | Purpose |
|---|---|---|---|
| 10.0.0.0/8 | 10.0.0.0 to 10.255.255.255 | 16,777,216 | Private, RFC 1918 |
| 172.16.0.0/12 | 172.16.0.0 to 172.31.255.255 | 1,048,576 | Private, RFC 1918 |
| 192.168.0.0/16 | 192.168.0.0 to 192.168.255.255 | 65,536 | Private, RFC 1918 |
| 100.64.0.0/10 | 100.64.0.0 to 100.127.255.255 | 4,194,304 | Carrier-grade NAT, RFC 6598 |
| 127.0.0.0/8 | 127.0.0.0 to 127.255.255.255 | 16,777,216 | Loopback |
| 169.254.0.0/16 | 169.254.0.0 to 169.254.255.255 | 65,536 | Link-local, RFC 3927 |
| 198.18.0.0/15 | 198.18.0.0 to 198.19.255.255 | 131,072 | Benchmarking, RFC 2544 |
| 224.0.0.0/4 | 224.0.0.0 to 239.255.255.255 | 268,435,456 | Multicast |

The three private blocks are often quoted loosely: the middle one starts at 172.16 and stops at 172.31, so 172.32.0.1 is public, while 172.0.0.1 is not part of the private range either. Carrier-grade NAT is not private space in the RFC 1918 sense and is the usual cause of a site-to-site VPN colliding with an ISP-assigned range. A 169.254 address on an interface normally means DHCP did not answer, and the cloud metadata endpoint 169.254.169.254 sits in that same link-local block. The three documentation blocks — 192.0.2.0/24, 198.51.100.0/24 and 203.0.113.0/24 — are safe to quote in examples and must not be used on real hosts.

## When the provider reserves more than two addresses

The usable count on this page is protocol arithmetic: total minus network and broadcast. Cloud platforms deduct more. AWS, for example, reserves five addresses in every subnet — network, VPC router, DNS, a future-use address and broadcast — so a /28 that the calculator reports as 14 usable yields 11 assignable addresses there, and a /27 yields 27 instead of 30. A 10.0.0.0/16 VPC split into /20s holds 16 subnets of 4,096 addresses; the calculator says 4,094 usable, while the provider hands out 4,091. Size subnets from the provider's number, then use this page to check that the network, broadcast and host ranges line up.

## The next step after the numbers

CIDR blocks describe internal topology — address plans, VPN ranges, firewall scopes — which is why the calculation stays in the browser instead of being sent to a server. For the arithmetic around it, convert a mask or a network integer to binary or hex with the [number base converter](/devops/tools/number-base/), check the shape of a pasted address with the [IPv4 regex pattern](/devops/tools/regex-patterns/) (it validates dotted-quad form, not prefix alignment), and pull addresses out of access or firewall logs with the [log parser](/devops/tools/log-parser/). More network utilities are listed under [DevOps tools](/devops/).
