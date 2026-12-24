# Experience Checklist: Follow an Import Through a Living City

**Purpose**: Test whether the requirements for route, picture, data, screens, access and failure are complete and unambiguous
**Created**: 2026-12-24
**Feature**: [spec.md](../spec.md)

**Review Ownership**: Items are marked only when the requirement's quality is satisfied; it says nothing about the code.
**Reviewed**: 2026-12-24 by the coordinating agent, as the author asked for autonomous work. The author may reopen any item.

## Route

- [x] CHK001 Is the target announced before any movement starts? [Completeness, Spec §FR-018]
- [x] CHK002 Is the outcome of drag, Escape and Skip during a flight defined separately? [Clarity, Spec §US4.1]
- [x] CHK003 Is it defined when a history entry is created? [Clarity, Clarifications]
- [x] CHK004 Is "return to the same view" measurable? [Measurability, Spec §SC-003]
- [x] CHK005 Are long or blocked routes specified? [Coverage, Spec §FR-019]
- [x] CHK006 Is a target inside the same grouped building covered? [Edge Case, Spec §Edge Cases]

## Picture, understood without text

- [x] CHK007 Is one meaning reserved for amber, so that the next place to go can be seen? [Clarity, Constitution II]
- [x] CHK008 Is the link between façade and source panel required visually, not only verbally? [Completeness, Spec §FR-016]
- [x] CHK009 Is there a way to check comprehension from frames alone? [Measurability, Spec §SC-008]
- [x] CHK010 Are the three leading frames described well enough to reject a weak one? [Clarity, Plan §Picture]
- [x] CHK011 Is the still image before WebGL required to show the same scene? [Consistency, Spec §FR-001]

## Data and truth

- [x] CHK012 Are partial tree, grouping and preview limits kept apart as three different notions? [Clarity, Spec §FR-006, FR-008, FR-014]
- [x] CHK013 Is every unresolved import given a stated reason? [Completeness, Data model]
- [x] CHK014 Is the claim allowed for last-commit marks bounded? [Clarity, Spec §FR-010]
- [x] CHK015 Is the demo prevented from imitating GitHub identity? [Consistency, Spec §FR-026]

## Screens and access

- [x] CHK016 Are 390 px, 1440 px and 9:16 named as checked sizes? [Coverage, Tasks T047]
- [x] CHK017 Is the share of the city that stays visible beside the source defined for small screens? [Measurability, Spec §US5.3]
- [x] CHK018 Are focus entry and return specified for opening and closing the panel? [Completeness, Spec §US5.4]
- [x] CHK019 Is behaviour under reduced motion a replacement rather than an omission? [Clarity, Spec §US5.1]

## Failure

- [x] CHK020 Does each failure have its own message and next action? [Completeness, Spec §FR-007]
- [x] CHK021 Is the order of two overlapping loads defined? [Coverage, Spec §FR-009]
- [x] CHK022 Is loss of WebGL during use covered, not only its absence at start? [Edge Case, Spec §US5.2]

## Notes

- CHK017 failed at first review: "part of the city" had no number. FR-024 now requires at least 30 % of the height.
