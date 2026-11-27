
from typing import Literal

from pydantic import BaseModel, ConfigDict


class SimulatedPaymentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    outcome: Literal["success", "failure"]
