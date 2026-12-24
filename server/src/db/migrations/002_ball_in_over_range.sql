ALTER TABLE balls DROP CONSTRAINT IF EXISTS balls_ball_in_over_check;
ALTER TABLE balls ADD CONSTRAINT balls_ball_in_over_check CHECK (ball_in_over >= 0 AND ball_in_over <= 6);
