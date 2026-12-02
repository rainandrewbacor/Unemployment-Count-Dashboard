from flask_wtf import FlaskForm
from wtforms import StringField, PasswordField, SubmitField
from wtforms.validators import InputRequired, EqualTo, Email, Length

from models import db, User

class RegisterForm(FlaskForm):
    email = StringField('Email', validators=[InputRequired(), Email(), Length(min=10, max=50)])
    password = PasswordField('Password', validators=[InputRequired(), Length(min=4)])
    confirm = PasswordField('Confirm Password', validators=[InputRequired(), EqualTo("password", message="Passwords must match.")])
    submit = SubmitField('Register')

    def validate_email(self, field):
        taken = db.session.scalar(db.select(User))

class LoginForm(FlaskForm):
    email = StringField('Email', validators=[InputRequired(), Email(), Length(min=10, max=50)])
    confirm = PasswordField('Confirm Password', validators=[InputRequired(), EqualTo("password", message="Passwords must match.")])
    submit = SubmitField('Login')
    