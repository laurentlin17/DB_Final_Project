from rest_framework import serializers

from .models import (
    AppUser,
    BookingSlot,
    Building,
    Classroom,
    Equipment,
    Period,
    VMyApplications,
)


class AppUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppUser
        fields = ["user_id", "name", "email", "phone", "dept", "user_type"]


class BuildingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Building
        fields = ["building_id", "building_name", "address"]


class EquipmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Equipment
        fields = ["equip_id", "equip_name"]


class PeriodSerializer(serializers.ModelSerializer):
    start_time = serializers.TimeField(format="%H:%M")
    end_time = serializers.TimeField(format="%H:%M")

    class Meta:
        model = Period
        fields = ["period_id", "start_time", "end_time"]


class ClassroomSerializer(serializers.ModelSerializer):
    building_id = serializers.CharField(source="building.building_id", read_only=True)
    building_name = serializers.CharField(source="building.building_name", read_only=True)
    equipments = serializers.SerializerMethodField()
    is_available = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = [
            "room_id",
            "building_id",
            "building_name",
            "room_name",
            "capacity",
            "room_type",
            "status",
            "equipments",
            "is_available",
        ]

    def get_equipments(self, obj):
        equip_map = self.context.get("equip_map", {})
        return equip_map.get(obj.room_id, [])

    def get_is_available(self, obj):
        busy_rooms = self.context.get("busy_rooms")
        if busy_rooms is None:
            return obj.status == "可用"
        return obj.status == "可用" and obj.room_id not in busy_rooms


class BookingSlotDetailSerializer(serializers.ModelSerializer):
    room_id = serializers.CharField(source="room.room_id", read_only=True)
    room_name = serializers.CharField(source="room.room_name", read_only=True)
    period_id = serializers.IntegerField(source="period.period_id", read_only=True)
    start_time = serializers.TimeField(source="period.start_time", format="%H:%M", read_only=True)
    end_time = serializers.TimeField(source="period.end_time", format="%H:%M", read_only=True)

    class Meta:
        model = BookingSlot
        fields = [
            "slot_id",
            "room_id",
            "room_name",
            "use_date",
            "period_id",
            "start_time",
            "end_time",
        ]


class VMyApplicationSerializer(serializers.ModelSerializer):
    slots = serializers.SerializerMethodField()

    class Meta:
        model = VMyApplications
        fields = [
            "app_id",
            "applicant_id",
            "applicant",
            "advisor_id",
            "advisor",
            "app_type",
            "event_name",
            "attendees",
            "note",
            "status",
            "apply_time",
            "review_time",
            "review_note",
            "reviewer",
            "first_date",
            "last_date",
            "n_slots",
            "slots",
        ]

    def get_slots(self, obj):
        slots_map = self.context.get("slots_map", {})
        return slots_map.get(obj.app_id, [])


class ApplicationCreateSerializer(serializers.Serializer):
    advisor_id = serializers.CharField(max_length=10, required=False, allow_null=True, allow_blank=True)
    event_name = serializers.CharField(max_length=50)
    attendees = serializers.IntegerField(min_value=1, max_value=500)
    note = serializers.CharField(max_length=200, required=False, allow_null=True, allow_blank=True)
    room_id = serializers.CharField(max_length=10)
    use_date = serializers.DateField()
    first_period = serializers.IntegerField(min_value=1, max_value=14)
    last_period = serializers.IntegerField(min_value=1, max_value=14)

    def validate(self, attrs):
        if attrs["last_period"] < attrs["first_period"]:
            raise serializers.ValidationError({"last_period": "結束節次不可早於開始節次。"})
        if attrs.get("advisor_id") == "":
            attrs["advisor_id"] = None
        if attrs.get("note") == "":
            attrs["note"] = None
        return attrs


class SlotUpdateItemSerializer(serializers.Serializer):
    slot_id = serializers.IntegerField()
    room_id = serializers.CharField(max_length=10)
    use_date = serializers.DateField()
    period_id = serializers.IntegerField(min_value=1, max_value=14)


class ApplicationUpdateSerializer(serializers.Serializer):
    event_name = serializers.CharField(max_length=50, required=False)
    attendees = serializers.IntegerField(min_value=1, max_value=500, required=False)
    note = serializers.CharField(max_length=200, required=False, allow_null=True, allow_blank=True)
    slot_updates = SlotUpdateItemSerializer(many=True, required=False)
