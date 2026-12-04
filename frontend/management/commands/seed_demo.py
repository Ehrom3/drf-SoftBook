"""Fills the database with demo content: people, posts, reels, stories, likes, comments, messages.

    python manage.py seed_demo                 # create (or recreate) demo content
    python manage.py seed_demo --for mans      # also add the demo people as friends of user "mans"
    python manage.py seed_demo --clear         # remove all demo content

All demo accounts have usernames starting with demo_ and the password demo12345.
"""
import io
import math
import random
from datetime import timedelta
from pathlib import Path

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFilter

from accounts.models import CustomUser, Profile
from content.models import Comment, Like, Post, Repost, Stories
from friendship.models import Friendship, Message

PREFIX = "demo_"
PASSWORD = "demo12345"
REELS_DIR = Path(__file__).resolve().parents[2] / "demo" / "reels"

PEOPLE = [
    ("alina", "Алина", "Каримова", True),
    ("timur", "Тимур", "Рахимов", True),
    ("dilnoza", "Дилноза", "Азимова", True),
    ("rustam", "Рустам", "Каримов", False),
    ("sara", "Сара", "Юсупова", False),
]

PALETTES = {
    "indigo": ("#2B2F8F", "#8E9AFB"),
    "sunset": ("#E2456E", "#F2B34B"),
    "mint": ("#1F9E77", "#C7CDFE"),
    "night": ("#121735", "#4552D9"),
    "sky": ("#9FB4FF", "#E5E8FD"),
}

POSTS = [
    ("alina", "Первый снег в горах. Кто со мной в субботу?", "mountains", "sky", "public", 2),
    ("timur", "Закончили макет главной страницы для SoftBook. Как вам цвета?", "shapes", "indigo", "public", 5),
    ("dilnoza", "Наша команда на хакатоне: 36 часов, 4 кружки кофе на человека и рабочий прототип", "bokeh", "sunset", "public", 9),
    ("rustam", "Новый скетч. Пробую минимализм", "waves", "mint", "public", 20),
    ("sara", "Вечерний город из окна общежития", "city", "night", "public", 28),
    ("alina", "Только для своих: фото с дня рождения", "bokeh", "indigo", "only_friends", 40),
]

REELS = [
    ("timur", "Закат над городом за 6 секунд", "sunset.webm", 4),
    ("dilnoza", "Огни ночного города", "lights.webm", 14),
    ("alina", "Облака над горами", "mountains.webm", 30),
]

COMMENTS = [
    "Очень красиво!", "Я в деле", "Где это?", "Класс, сохранила себе", "Цвета огонь",
    "Как ты это сделал?", "Хочу так же", "Супер!", "Возьмите и меня", "Вау",
]

MESSAGES = [
    ("Привет! Ты уже видел новую ленту?", "Да, выглядит здорово", "Тогда вечером созвон по проекту?", "Договорились, в 19:00"),
    ("Скинь, пожалуйста, ссылку на swagger", "Держи: /swagger/", "Спасибо!"),
]


def _hex(color):
    color = color.lstrip("#")
    return tuple(int(color[i:i + 2], 16) for i in (0, 2, 4))


def picture(kind, palette, size=(1080, 1080), seed=0):
    """A soft illustration in the SoftBook palette, generated without any external files."""
    rnd = random.Random(seed)
    w, h = size
    top, bottom = (_hex(c) for c in PALETTES[palette])
    img = Image.new("RGB", size)
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        draw.line([(0, y), (w, y)], fill=tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)))

    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    if kind == "mountains":
        for base, amp, color, phase in [(0.62, 0.28, (69, 82, 217, 255), 0.4), (0.72, 0.2, (47, 58, 168, 255), 1.7), (0.84, 0.12, (26, 33, 66, 255), 2.9)]:
            points = [(0, h)] + [(x, h * base - abs(math.sin(x / (w / 6) + phase)) * h * amp) for x in range(0, w + 8, 8)] + [(w, h)]
            d.polygon(points, fill=color)
        d.ellipse([w * 0.66, h * 0.12, w * 0.82, h * 0.28], fill=(255, 255, 255, 220))
    elif kind == "city":
        d.ellipse([w * 0.6, h * 0.14, w * 0.78, h * 0.32], fill=(255, 236, 190, 230))
        x = 0
        while x < w:
            bw, bh = rnd.randint(70, 150), rnd.randint(int(h * 0.25), int(h * 0.6))
            d.rectangle([x, h - bh, x + bw, h], fill=(18, 23, 53, 255))
            for wy in range(h - bh + 24, h - 20, 40):
                for wx in range(x + 14, x + bw - 14, 28):
                    if rnd.random() > 0.45:
                        d.rectangle([wx, wy, wx + 12, wy + 18], fill=(255, 214, 120, 230))
            x += bw + rnd.randint(4, 16)
    elif kind == "waves":
        for i in range(7):
            y0 = h * (0.25 + i * 0.1)
            pts = [(x, y0 + math.sin(x / 90 + i) * 30) for x in range(0, w + 10, 10)]
            d.line(pts, fill=(255, 255, 255, 150 - i * 14), width=10)
    elif kind == "shapes":
        for _ in range(9):
            s = rnd.randint(90, 260)
            x, y = rnd.randint(-40, w - 60), rnd.randint(-40, h - 60)
            color = rnd.choice([(255, 255, 255, 120), (226, 69, 110, 170), (233, 162, 59, 170), (31, 158, 119, 160)])
            if rnd.random() > 0.5:
                d.rounded_rectangle([x, y, x + s, y + s * 0.6], radius=40, fill=color)
            else:
                d.ellipse([x, y, x + s, y + s], fill=color)
    else:  # bokeh
        for _ in range(38):
            r = rnd.randint(20, 110)
            x, y = rnd.randint(0, w), rnd.randint(0, h)
            color = rnd.choice([(255, 255, 255), (255, 214, 120), (142, 154, 251), (226, 69, 110)])
            d.ellipse([x - r, y - r, x + r, y + r], fill=(*color, rnd.randint(40, 120)))
        layer = layer.filter(ImageFilter.GaussianBlur(6))

    img = Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=86)
    return buf.getvalue()


class Command(BaseCommand):
    help = "Создаёт демо-контент: людей, посты, reels, истории, лайки, комментарии и переписку."

    def add_arguments(self, parser):
        parser.add_argument("--for", dest="for_user", help="логин пользователя, которому добавить демо-друзей и сообщения")
        parser.add_argument("--clear", action="store_true", help="только удалить демо-контент")

    def handle(self, *args, for_user=None, clear=False, **options):
        target = None
        if for_user:
            target = CustomUser.objects.filter(username=for_user).first()
            if target is None:
                raise CommandError(f"Пользователь «{for_user}» не найден.")

        removed = self.clear()
        if clear:
            self.stdout.write(self.style.SUCCESS(f"Демо-контент удалён (аккаунтов: {removed})."))
            return
        if not REELS_DIR.is_dir():
            raise CommandError(f"Нет папки с демо-видео: {REELS_DIR}")

        with transaction.atomic():
            self.seed(target)

        self.stdout.write(self.style.SUCCESS("Демо-контент готов."))
        self.stdout.write(f"Аккаунты: {', '.join(PREFIX + p[0] for p in PEOPLE)}. Пароль у всех: {PASSWORD}")
        if target:
            self.stdout.write(f"{target.username}: 3 демо-друга, 1 входящая заявка и 2 переписки.")

    def clear(self):
        users = list(CustomUser.objects.filter(username__startswith=PREFIX))
        for user in users:
            files = [p.file for p in Post.objects.filter(author=user)] + [s.file for s in Stories.objects.filter(author=user)]
            profile = Profile.objects.filter(user=user).first()
            if profile and profile.avatar:
                files.append(profile.avatar)
            for f in files:
                if f:
                    f.delete(save=False)
            user.delete()
        return len(users)

    def seed(self, target):
        now = timezone.now()
        rnd = random.Random(7)

        people = {}
        for i, (key, first, last, with_avatar) in enumerate(PEOPLE):
            user = CustomUser.objects.create_user(
                username=PREFIX + key, email=f"{key}@demo.softbook", password=PASSWORD,
                first_name=first, last_name=last, is_active=True,
            )
            profile = Profile.objects.create(user=user)
            if with_avatar:
                kind = ["bokeh", "mountains", "shapes"][i % 3]
                palette = ["sunset", "mint", "indigo"][i % 3]
                profile.avatar.save(f"{PREFIX}{key}.jpg", ContentFile(picture(kind, palette, (320, 320), seed=i)), save=True)
            people[key] = user

        everyone = list(people.values()) + ([target] if target else [])

        posts = []
        for i, (key, text, kind, palette, visibility, hours_ago) in enumerate(POSTS):
            post = Post.objects.create(
                author=people[key], description=text, type="post", visibility=visibility,
                file=ContentFile(picture(kind, palette, seed=100 + i), name=f"{PREFIX}post{i}.jpg"),
            )
            Post.objects.filter(pk=post.pk).update(created_at=now - timedelta(hours=hours_ago), views=rnd.randint(12, 240))
            posts.append(post)

        reels = []
        for i, (key, text, filename, hours_ago) in enumerate(REELS):
            data = (REELS_DIR / filename).read_bytes()
            reel = Post.objects.create(
                author=people[key], description=text, type="reels", visibility="public",
                file=ContentFile(data, name=f"{PREFIX}{filename}"),
            )
            Post.objects.filter(pk=reel.pk).update(created_at=now - timedelta(hours=hours_ago), views=rnd.randint(80, 900))
            reels.append(reel)

        for item in posts + reels:
            fans = rnd.sample(everyone, k=rnd.randint(1, len(everyone)))
            for fan in fans:
                if fan != item.author:
                    Like.objects.create(post=item, author=fan)
            for _ in range(rnd.randint(0, 3)):
                author = rnd.choice([u for u in everyone if u != item.author])
                Comment.objects.create(post=item, author=author, text=rnd.choice(COMMENTS))

        Repost.objects.create(post=reels[0], author=people["alina"], text="Смотрите, какой вид!")
        Repost.objects.create(post=reels[1], author=people["rustam"])

        for i, key in enumerate(["alina", "dilnoza", "sara"]):
            Stories.objects.create(
                author=people[key], visibility="public", expires_at=now + timedelta(hours=20 - i * 3),
                file=ContentFile(picture(["sunset", "bokeh", "city"][i] if i != 0 else "mountains", ["sunset", "night", "indigo"][i], (720, 1280), seed=300 + i),
                                 name=f"{PREFIX}story{i}.jpg"),
            )

        pairs = [("alina", "timur"), ("alina", "dilnoza"), ("timur", "rustam"), ("dilnoza", "sara")]
        for a, b in pairs:
            Friendship.objects.create(sender=people[a], receiver=people[b], status=Friendship.Status.ACCEPTED)

        if target:
            for key in ("alina", "timur", "dilnoza"):
                Friendship.objects.create(sender=people[key], receiver=target, status=Friendship.Status.ACCEPTED)
            Friendship.objects.create(sender=people["sara"], receiver=target, status=Friendship.Status.PENDING)
            for key, lines in zip(("alina", "timur"), MESSAGES):
                for n, text in enumerate(lines):
                    sender, receiver = (people[key], target) if n % 2 == 0 else (target, people[key])
                    Message.objects.create(sender=sender, receiver=receiver, text=text)
