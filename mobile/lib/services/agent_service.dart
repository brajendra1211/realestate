import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/network/endpoints.dart';
import '../models/agent_lookup_result.dart';
import '../models/agent_profile.dart';
import '../models/agent_registration_result.dart';

class AgentService {
  AgentService(this._dio);

  final Dio _dio;

  Future<AgentProfile> me() async {
    try {
      final res = await _dio.get(Endpoints.agentMe);
      return AgentProfile.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<AgentRegistrationResult> register({
    required String name,
    required String email,
    required String password,
    String? phone,
    String? alternatePhone,
    String? otp,
    String? phoneProof,
    required String shopName,
    required String shopAddress,
    required String city,
    String? placePoint,
    int? yearsExperience,
    int? staffCount,
    String? reraNumber,
    String? gstNumber,
    String? referredByAgentCode,
  }) async {
    try {
      final res = await _dio.post(
        Endpoints.agentRegister,
        data: {
          'name': name,
          'email': email,
          'password': password,
          'phone': ?phone,
          'alternatePhone': ?alternatePhone,
          'otp': ?otp,
          'phoneProof': ?phoneProof,
          'shopName': shopName,
          'shopAddress': shopAddress,
          'city': city,
          'placePoint': ?placePoint,
          'yearsExperience': ?yearsExperience,
          'staffCount': ?staffCount,
          'reraNumber': ?reraNumber,
          'gstNumber': ?gstNumber,
          'documents': const [],
          'referredByAgentCode': ?referredByAgentCode,
        },
      );
      return AgentRegistrationResult.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// Sends the WhatsApp OTP that proves the mobile number before registering.
  Future<void> sendRegistrationOtp(String phone) async {
    try {
      await _dio.post(Endpoints.agentRegisterOtp, data: {'phone': phone});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// Requires any logged-in session — do not call from pre-auth screens
  /// like registration.
  Future<AgentLookupResult> lookupByCode(String code) async {
    try {
      final res = await _dio.get(
        Endpoints.agentLookup,
        queryParameters: {'code': code},
      );
      return AgentLookupResult.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
