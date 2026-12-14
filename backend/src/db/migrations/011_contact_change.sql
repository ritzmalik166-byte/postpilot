-- My profile: a signed-in user can change their own mobile number and email, each confirmed with an SMS code.
ALTER TABLE otp_challenges
  MODIFY COLUMN purpose ENUM('signup','login','add_phone','change_phone','change_email') NOT NULL;
