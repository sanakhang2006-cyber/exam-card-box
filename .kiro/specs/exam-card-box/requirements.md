# Requirements Document

## Introduction

Exam Card Box is a small web app for students. A student uploads lecture slides (PDF or PowerPoint) or pastes text. The app uses an AI model to produce short revision notes, 10 multiple-choice quiz questions, and a one-page cheat sheet. The quiz follows the Leitner box method: questions answered wrongly return to the first box and appear more often, and questions answered correctly move to a later box and appear less often. The interface is simple and clean. The scope is limited so that one developer can finish it in one day.

Scope limits for the one-day build: a single user per browser, no accounts, study progress stored in the browser, one study set active at a time (previous sets may be kept in browser storage), and no export formats beyond printing the cheat sheet.

## Glossary

- **Exam_Card_Box**: The web application as a whole.
- **Input_Handler**: The component that accepts uploaded files and pasted text and extracts plain text.
- **Generator**: The component that sends extracted text to the AI_Service and validates the response.
- **AI_Service**: The external AI language model API used to produce study material.
- **Study_Set**: The generated output for one input: one Notes_Page, 10 Quiz_Cards, and one Cheat_Sheet.
- **Notes_Page**: The short revision notes in a Study_Set.
- **Quiz_Card**: One multiple-choice question with 4 answer options, exactly one correct option, and a short explanation.
- **Cheat_Sheet**: A one-page condensed summary of key terms, formulas, and facts in a Study_Set.
- **Leitner_Box**: One of 5 numbered boxes (1 to 5) that hold Quiz_Cards. Box 1 is reviewed most often and Box 5 least often.
- **Quiz_Session**: One run of the quiz in which the Quiz_Engine presents due Quiz_Cards one at a time.
- **Quiz_Engine**: The component that selects Quiz_Cards, records answers, and moves Quiz_Cards between Leitner_Boxes.
- **Progress_Store**: The browser local storage that holds Study_Sets and Quiz_Card box positions.
- **Student**: The person using Exam_Card_Box.

## Requirements

### Requirement 1: Provide Study Input

**User Story:** As a Student, I want to upload slides or paste text, so that I can create study material from my own course content.

#### Acceptance Criteria

1. WHEN the Student selects a PDF file, THE Input_Handler SHALL extract the text content of the file.
2. WHEN the Student selects a PowerPoint file in .pptx format, THE Input_Handler SHALL extract the text content of all slides.
3. WHEN the Student pastes text into the text field, THE Input_Handler SHALL accept the pasted text as input.
4. IF the Student selects a file that is not a PDF or .pptx file, THEN THE Input_Handler SHALL display a message that lists the supported file types.
5. IF the selected file exceeds 10 MB, THEN THE Input_Handler SHALL reject the file and display the 10 MB limit.
6. IF the extracted or pasted text contains fewer than 200 characters, THEN THE Input_Handler SHALL display a message that more content is required.
7. IF text extraction fails, THEN THE Input_Handler SHALL display an error message that names the file and keep the Student on the input screen.
8. WHERE the extracted or pasted text exceeds 30000 characters, THE Input_Handler SHALL truncate the text to 30000 characters and display a notice that truncation occurred.

### Requirement 2: Generate Study Material

**User Story:** As a Student, I want the app to generate notes, quiz questions, and a cheat sheet, so that I can revise without writing them myself.

#### Acceptance Criteria

1. WHEN the Student submits valid input text, THE Generator SHALL request one Study_Set from the AI_Service.
2. WHILE the Generator waits for the AI_Service, THE Exam_Card_Box SHALL display a progress indicator and disable the submit control.
3. WHEN the AI_Service returns a response, THE Generator SHALL validate that the Study_Set contains one Notes_Page, one Cheat_Sheet, and exactly 10 Quiz_Cards.
4. THE Generator SHALL require each Quiz_Card to have a question, 4 answer options, one correct option, and an explanation.
5. IF the AI_Service response fails validation, THEN THE Generator SHALL retry the request once.
6. IF the retry fails or the AI_Service is unreachable, THEN THE Generator SHALL display an error message and keep the input text available for resubmission.
7. WHEN a Study_Set passes validation, THE Exam_Card_Box SHALL save the Study_Set to the Progress_Store and display the Study_Set.
8. THE Exam_Card_Box SHALL keep the AI_Service API key on the server side and exclude the key from browser-delivered code.

### Requirement 3: Revision Notes

**User Story:** As a Student, I want short revision notes, so that I can quickly review the main ideas.

#### Acceptance Criteria

1. THE Generator SHALL produce a Notes_Page of no more than 400 words.
2. WHEN a Study_Set is displayed, THE Exam_Card_Box SHALL show the Notes_Page as a titled list of headed sections with bullet points.

### Requirement 4: Cheat Sheet

**User Story:** As a Student, I want a one-page cheat sheet, so that I can print it for last-minute revision.

#### Acceptance Criteria

1. THE Generator SHALL produce a Cheat_Sheet of no more than 300 words.
2. WHEN a Study_Set is displayed, THE Exam_Card_Box SHALL show the Cheat_Sheet in a compact layout.
3. WHEN the Student selects the print control, THE Exam_Card_Box SHALL open the browser print dialog with a print layout that fits the Cheat_Sheet on one A4 page.

### Requirement 5: Leitner Box Quiz

**User Story:** As a Student, I want a Leitner box quiz, so that questions I get wrong come back more often and questions I know appear less often.

#### Acceptance Criteria

1. WHEN a Study_Set is saved, THE Quiz_Engine SHALL place all 10 Quiz_Cards in Leitner_Box 1.
2. WHEN the Student starts a Quiz_Session, THE Quiz_Engine SHALL present the Quiz_Cards that are due, one at a time.
3. WHEN the Student selects an answer option, THE Quiz_Engine SHALL show whether the answer is correct, show the correct option, and show the explanation.
4. WHEN the Student answers a Quiz_Card correctly, THE Quiz_Engine SHALL move the Quiz_Card to the next higher Leitner_Box, up to Leitner_Box 5.
5. WHEN the Student answers a Quiz_Card incorrectly, THE Quiz_Engine SHALL move the Quiz_Card to Leitner_Box 1.
6. THE Quiz_Engine SHALL treat a Quiz_Card in Leitner_Box 1 as due in every Quiz_Session, a Quiz_Card in Leitner_Box 2 as due every 2nd Quiz_Session, Leitner_Box 3 every 4th, Leitner_Box 4 every 8th, and Leitner_Box 5 every 16th.
7. WHEN the Student starts a Quiz_Session, THE Quiz_Engine SHALL present the due Quiz_Cards in random order.
8. WHEN every due Quiz_Card in a Quiz_Session has been answered, THE Quiz_Engine SHALL display a summary with the count of correct answers, the count of incorrect answers, and the number of Quiz_Cards in each Leitner_Box.
9. IF no Quiz_Card is due when the Student starts a Quiz_Session, THEN THE Quiz_Engine SHALL display the number of Quiz_Cards in each Leitner_Box and offer to start a Quiz_Session that includes all Quiz_Cards.
10. WHEN the Student answers a Quiz_Card, THE Quiz_Engine SHALL record the new Leitner_Box position in the Progress_Store before presenting the next Quiz_Card.

### Requirement 6: Persist Progress

**User Story:** As a Student, I want my study sets and quiz progress to be saved, so that I can return later and continue.

#### Acceptance Criteria

1. WHEN the Student reopens Exam_Card_Box in the same browser, THE Exam_Card_Box SHALL load saved Study_Sets and Quiz_Card box positions from the Progress_Store.
2. THE Exam_Card_Box SHALL serialize each Study_Set and its Quiz_Card box positions to JSON for the Progress_Store.
3. FOR ALL valid Study_Sets, serializing to JSON then deserializing SHALL produce an equivalent Study_Set with the same Quiz_Card box positions (round-trip property).
4. IF the Progress_Store contains data that cannot be deserialized, THEN THE Exam_Card_Box SHALL display a message and start with an empty Progress_Store.
5. WHEN the Student selects the delete control for a Study_Set and confirms, THE Exam_Card_Box SHALL remove that Study_Set and its box positions from the Progress_Store.

### Requirement 7: Simple Interface

**User Story:** As a Student, I want a simple and clean interface, so that I can focus on studying.

#### Acceptance Criteria

1. THE Exam_Card_Box SHALL provide three views for a Study_Set: Notes, Quiz, and Cheat Sheet, reachable through one navigation bar.
2. THE Exam_Card_Box SHALL provide one input screen with a file selector, a text field, and a single generate button.
3. THE Exam_Card_Box SHALL display the number of Quiz_Cards in each Leitner_Box on the Quiz view as five labeled boxes.
4. THE Exam_Card_Box SHALL render all views without horizontal scrolling at viewport widths from 360 px to 1440 px.
5. THE Exam_Card_Box SHALL use a text-to-background color contrast ratio of at least 4.5:1.
6. THE Exam_Card_Box SHALL allow the Student to answer Quiz_Cards using the keyboard only.
