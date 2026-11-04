# New Changes Required

Install Mediapipe library.

1. Implement face tracking using MediaPipe. Modify the model to detect facial features and overlay virtual jewelry on the appropriate facial features.
2. Add white background layer for live face tracking. Replace original background with white background.
3. Highlight the area where face should be faced, track the facial distance from the camera to maintain proper positioning of the face in the frame. If the user is too far or too near, send a popup notification with appropriate message.
4. Implement a feature to detect and highlight only one face at a  time,if multiple faces are detected, send a popup notification with proper message.
5. In the current version of the system, the ear tracking points are not properly calibrated. The jewelry is not placed properly on the ears. They are placed below the eyes. Fix it.

