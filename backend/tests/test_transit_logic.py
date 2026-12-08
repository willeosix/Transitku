import unittest

import transit_logic as tl

# A straight north-bound line of stops about 1.1 km apart (0.01 degree latitude).
LINE = [{"latitude": -6.95 + 0.01 * i, "longitude": 107.60} for i in range(4)]


class FindNextStopIndex(unittest.TestCase):
    def test_bus_between_two_stops_gets_the_stop_ahead(self):
        self.assertEqual(tl.find_next_stop_index(-6.935, 107.60, LINE), 2)

    def test_bus_before_the_first_stop_gets_the_first_stop(self):
        self.assertEqual(tl.find_next_stop_index(-6.96, 107.60, LINE), 0)

    def test_bus_past_the_last_stop_has_no_next_stop(self):
        self.assertIsNone(tl.find_next_stop_index(-6.91, 107.60, LINE))

    def test_same_position_on_reversed_stop_list_gives_the_stop_in_the_other_direction(self):
        reversed_line = list(reversed(LINE))
        idx = tl.find_next_stop_index(-6.935, 107.60, reversed_line)
        self.assertEqual(reversed_line[idx], LINE[1])

    def test_bus_slightly_off_the_line_still_matches_the_nearest_segment(self):
        self.assertEqual(tl.find_next_stop_index(-6.935, 107.6015, LINE), 2)

    def test_no_stops_gives_none(self):
        self.assertIsNone(tl.find_next_stop_index(-6.93, 107.60, []))

    def test_single_stop_is_always_the_next_stop(self):
        self.assertEqual(tl.find_next_stop_index(-6.93, 107.60, LINE[:1]), 0)


class EtaMinutes(unittest.TestCase):
    def test_eta_is_distance_over_speed(self):
        self.assertEqual(tl.eta_minutes(5.0, 30.0), 10)

    def test_slow_bus_uses_the_minimum_speed(self):
        self.assertEqual(tl.eta_minutes(2.0, 1.0), round(2.0 / tl.MIN_SPEED_KMH * 60))

    def test_eta_is_clamped_to_the_allowed_range(self):
        self.assertEqual(tl.eta_minutes(0.0, 30.0), tl.MIN_ETA_MIN)
        self.assertEqual(tl.eta_minutes(100.0, 10.0), tl.MAX_ETA_MIN)


class EffectiveSpeed(unittest.TestCase):
    def test_moving_bus_keeps_its_gps_speed(self):
        self.assertEqual(tl.effective_speed_kmh(36, False), 36.0)

    def test_stopped_or_missing_speed_falls_back_by_weather(self):
        self.assertEqual(tl.effective_speed_kmh(0, False), tl.DEFAULT_SPEED_KMH)
        self.assertEqual(tl.effective_speed_kmh(None, True), tl.RAIN_SPEED_KMH)


class NextStopAndEta(unittest.TestCase):
    def test_eta_is_measured_to_the_next_stop_not_the_nearest_stop_behind(self):
        # 0.002 degree (about 220 m) past stop 1, so about 890 m before stop 2.
        idx, eta = tl.next_stop_and_eta(-6.938, 107.60, LINE, 12, False)
        self.assertEqual(idx, 2)
        self.assertEqual(eta, 4)  # 0.89 km at 12 km/h is about 4.4 min

    def test_end_of_route_gives_no_stop_and_no_eta(self):
        self.assertEqual(tl.next_stop_and_eta(-6.91, 107.60, LINE, 30, False), (None, None))


class RouteLines(unittest.TestCase):
    def test_decode_polyline_reads_the_google_example(self):
        # Example from Google's encoded polyline format documentation.
        points = tl.decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")
        self.assertEqual(points, [(38.5, -120.2), (40.7, -120.95), (43.252, -126.453)])

    def test_point_on_the_line_has_zero_distance(self):
        line = [(-6.95, 107.60), (-6.93, 107.60)]
        self.assertAlmostEqual(tl.distance_to_line_km(-6.94, 107.60, line), 0.0, places=3)

    def test_distance_to_line_is_measured_to_the_nearest_segment(self):
        line = [(-6.95, 107.60), (-6.93, 107.60)]
        # 0.001 degree of longitude east of the line is about 110 m.
        self.assertAlmostEqual(tl.distance_to_line_km(-6.94, 107.601, line), 0.110, places=2)

    def test_empty_line_has_no_distance(self):
        self.assertIsNone(tl.distance_to_line_km(-6.94, 107.60, []))

    def test_route_points_toward_picks_the_direction_by_terminal(self):
        routes = [{"toward": "Pasar Baru ABC", "points": "AAA"}, {"toward": "Simpang Kircon", "points": "BBB"}]
        self.assertEqual(tl.route_points_toward(routes, "simpang kircon"), "BBB")
        self.assertEqual(tl.route_points_toward(routes, "Leuwipanjang"), "")


if __name__ == "__main__":
    unittest.main()


class IsOffRoute(unittest.TestCase):
    # North-bound line along longitude 107.60; 0.001 degree of longitude is about 110 m here.
    ROUTE = [(-6.95, 107.60), (-6.92, 107.60)]

    def test_bus_on_the_line_is_on_route(self):
        self.assertFalse(tl.is_off_route(-6.935, 107.6005, self.ROUTE))

    def test_bus_two_kilometres_away_is_off_route(self):
        self.assertTrue(tl.is_off_route(-6.935, 107.618, self.ROUTE))

    def test_bus_just_inside_the_limit_is_on_route(self):
        self.assertFalse(tl.is_off_route(-6.935, 107.6025, self.ROUTE))

    def test_unknown_line_never_counts_as_off_route(self):
        self.assertFalse(tl.is_off_route(-6.935, 107.65, []))

