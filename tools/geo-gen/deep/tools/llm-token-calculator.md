## The estimator, stated precisely

The count is `ceil(length / 2)`, where `length` is the number of UTF-16 code units in your text: the code walks two characters at a time and counts one token per pair, with the last single character counted as its own token. Nothing about the content is inspected. A 1,000-character English paragraph therefore reports 500 tokens, and the pricing rows multiply that number by each model's input and output rate per million tokens.

That makes the output an **upper bound**, not an estimate in the statistical sense. It cannot be low for prose, because real tokenizers routinely pack three to five English characters into one token. It can be close for punctuation-dense text, where a tokenizer is genuinely paying per bracket and quote. And it can be wrong in either direction for non-Latin scripts.

## What a real tokenizer does

Production models do not split by characters. They use byte-pair encoding (BPE) or a byte-level variant: a fixed vocabulary is learned from data, frequent byte sequences become whole tokens, and text is greedily segmented into the longest vocabulary pieces that exist. The consequences for budgeting:

- **English prose** averages roughly 4 characters per token, about 0.75 words per token. This page assumes 2 characters per token, so it overstates prose by about 2×.
- **Code** runs denser, around 3 characters per token, because indentation, punctuation and short identifiers fragment into separate tokens.
- **Minified JSON** is heavier still. Braces, quotes and colons are often tokens of their own, so a minified payload can approach 2 characters per token — the heuristic happens to be near reality there.
- **Non-Latin text** is the weak spot. Chinese, Japanese and Korean characters may cost one to two tokens each depending on the model's vocabulary, and emoji cost several tokens because they are encoded as multi-byte sequences. The UTF-16 walk on this page treats each emoji as two code units (one token) and each CJK character as one code unit (half a token), which can under- or over-count depending on the model.
- **Numbers** are split into short digit groups by modern OpenAI tokenizers, so a long id string like `1234567890` costs several tokens, not one.

Encoding names are worth knowing: `cl100k_base` covers GPT-4 and GPT-3.5-era models, `o200k_base` covers the GPT-4o family and later, and every major provider ships its own vocabulary. The vocabulary is part of the model's contract, so a count from the wrong encoding can be off by 10–20% even for plain English.

## Where the pricing columns are useful and where they mislead

Each row is `tokens ÷ 1,000,000 × rate`, calculated with the same inflated token count for input and output. Two asymmetries are captured correctly: output tokens are listed at a higher rate than input tokens (typically 3–5×), and the models have very different sticker prices — which makes the table good for *relative* comparison ("is this prompt cheaper on the small model?") and for order-of-magnitude sanity checks ("is this batch going to cost cents or dollars?").

It is not an invoice. The rates are pinned in the page rather than fetched, so they represent a snapshot from the 2024–2025 generation of models; providers have since cut prices and introduced new tiers (cached input, batch discounts, long-context surcharges) that a single input/output pair cannot express. For an exact figure, count with the provider's tokenizer and read the current price list.

## Getting an exact count

When the number matters — billing reconciliation, context-window limits, truncation logic — use the provider's own tooling:

- **OpenAI:** the `tiktoken` library (`pip install tiktoken`; `tiktoken.encoding_for_model("gpt-4o")`), which runs locally and offline once the vocabulary file is cached.
- **Anthropic:** the `count_tokens` endpoint of the Messages API, which returns the exact count for a given model including message overhead.
- **Google:** the `countTokens` method on the Generative Language API.
- **Local models:** the `tokenizers` library or the tokenizer JSON shipped with the model, loaded with the exact same special-token settings you use for inference.
- **Rough cross-check:** `wc -c` gives bytes, not tokens; for UTF-8 text, bytes ÷ 4 is a decent English estimate and bytes ÷ 3 a decent code estimate. For Chinese text, expect roughly one token per character or worse.

Whichever you use, pin it: counts drift between tokenizer versions and between model generations, and a truncated prompt that fit yesterday can silently lose its last instruction after a model upgrade.
