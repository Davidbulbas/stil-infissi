# Visual review acceptance criteria

- Capture mobile, tablet and desktop screenshots in isolated local browser sessions with external requests blocked.
- Use synthetic data only; never capture authenticated customer records.
- Compare screenshots against an explicitly approved baseline using identical viewport, fonts and animation settings.
- Flag layout shifts, clipping, overlap and unexpected image changes for human review.
- A future local vision model may review screenshots, but must cite visible evidence and distinguish subjective design feedback from defects.
- Do not automatically approve a baseline, modify production or publish screenshots containing personal data.
- Status: specification only; visual comparison and vision model are not implemented.
